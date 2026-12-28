import {
  DEFAULT_TOP_K,
  MAX_SEARCH_QUERY_LENGTH,
  searchKnowledgeBase,
  SearchServiceError,
  type SearchMatch,
} from "@/lib/knowledge/search";
import type { DocumentCategory } from "@/types/support";

const OLLAMA_CHAT_URL = "http://127.0.0.1:11434/api/chat";
const CHAT_MODEL = "qwen3:1.7b";
const CHAT_TIMEOUT_MS = 90_000;
const MAX_HISTORY_MESSAGES = 6;
const MAX_HISTORY_MESSAGE_LENGTH = 2000;
const MAX_TOTAL_HISTORY_CHARS = 8000;
const STREAM_MARKER_HOLD_CHARS = 20;
const NOT_FOUND_ANSWER =
  "I couldn't find this information in the knowledge base.";
const DEFAULT_CLARIFICATION_QUESTION =
  "Could you please clarify what specific topic, feature, or issue you're asking about?";

const DANGLING_REFERENCE_PATTERN =
  /\b(it|its|that|this|those|these|they|them|their|there|ones?|same)\b/i;

const CONTINUATION_START_PATTERN =
  /^(and|also|or|so|then|plus|else|besides|otherwise|instead|except|what about|how about)\b/i;

const PREPOSITIONAL_FRAGMENT_START_PATTERN =
  /^(for|with|without|during|after|before|under)\b/i;

const QUESTION_STRUCTURE_PATTERN =
  /\b(who|what|which|where|when|why|how|is|are|was|were|do|does|did|can|could|will|would|should|has|have|had)\b/i;

const TRAILING_FOLLOWUP_PATTERN = /\b(too|as well|either|instead)\s*[?!.]*$/i;

const GENERIC_FILLER_WORDS = new Set([
  "a",
  "an",
  "the",
  "what",
  "which",
  "who",
  "where",
  "when",
  "why",
  "how",
  "is",
  "are",
  "was",
  "were",
  "do",
  "does",
  "did",
  "can",
  "could",
  "would",
  "should",
  "about",
  "for",
  "of",
  "to",
  "on",
  "in",
  "with",
  "me",
  "you",
  "tell",
  "explain",
  "more",
  "details",
  "please",
  "work",
  "works",
  "calculated",
  "mean",
  "means",
  "it",
  "its",
  "that",
  "this",
  "those",
  "these",
  "they",
  "them",
  "their",
  "there",
]);

interface AnswerRequestBody {
  question?: unknown;
  query?: unknown;
  history?: unknown;
  stream?: unknown;
}

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface OllamaChatChunk {
  message?: {
    content?: unknown;
  };
  done?: unknown;
}

interface QuestionAnalysisOutput {
  status?: unknown;
  standaloneQuery?: unknown;
  clarificationQuestion?: unknown;
}

interface ModelGroundedOutput {
  status?: unknown;
  found?: unknown;
  answer?: unknown;
  citedSources?: unknown;
}

export interface AnswerSource {
  documentId: string;
  title: string;
  fileName: string;
  category: DocumentCategory;
  chunkIndex: number;
  score: number;
}

export type AnswerStreamEvent =
  | { type: "delta"; text: string }
  | { type: "done"; answer: string; sources: AnswerSource[] }
  | { type: "error"; error: string };

class AnswerServiceError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function validateHistory(
  rawHistory: unknown
): { ok: true; history: ChatHistoryMessage[] } | { ok: false; error: string } {
  if (rawHistory === undefined) {
    return { ok: true, history: [] };
  }

  if (!Array.isArray(rawHistory)) {
    return { ok: false, error: "History must be an array of messages." };
  }

  if (rawHistory.length > MAX_HISTORY_MESSAGES) {
    return {
      ok: false,
      error: `History cannot contain more than ${MAX_HISTORY_MESSAGES} messages.`,
    };
  }

  const validated: ChatHistoryMessage[] = [];
  let totalChars = 0;

  for (const item of rawHistory) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: "Each history entry must be an object." };
    }

    const { role, content } = item as { role?: unknown; content?: unknown };
    if (role !== "user" && role !== "assistant") {
      return {
        ok: false,
        error: 'History message role must be "user" or "assistant".',
      };
    }

    if (typeof content !== "string") {
      return { ok: false, error: "History message content must be a string." };
    }

    const trimmedContent = content.trim();
    if (trimmedContent.length === 0) {
      return { ok: false, error: "History message content cannot be empty." };
    }

    if (trimmedContent.length > MAX_HISTORY_MESSAGE_LENGTH) {
      return {
        ok: false,
        error: `Each history message must be ${MAX_HISTORY_MESSAGE_LENGTH} characters or fewer.`,
      };
    }

    totalChars += trimmedContent.length;
    if (totalChars > MAX_TOTAL_HISTORY_CHARS) {
      return {
        ok: false,
        error: `Total history length must be ${MAX_TOTAL_HISTORY_CHARS} characters or fewer.`,
      };
    }

    validated.push({ role, content: trimmedContent });
  }

  return { ok: true, history: validated };
}

/**
 * Returns true when a question contains only generic filler or pronoun words
 * and names no concrete product, billing, or policy subject.
 */
function hasNoConcreteSubject(question: string): boolean {
  const words = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return true;

  const substantiveWords = words.filter((w) => !GENERIC_FILLER_WORDS.has(w));
  return substantiveWords.length === 0;
}

/**
 * Determines whether a question needs context resolution (pronouns, elliptical
 * continuations like "And for annual plans?", or generic subjectless phrasing).
 * Self-contained questions (even short ones like "Refund policy?") bypass this.
 */
function needsContextResolution(question: string): boolean {
  const trimmed = question.trim();
  if (!trimmed) return false;
  if (hasNoConcreteSubject(trimmed)) return true;
  if (DANGLING_REFERENCE_PATTERN.test(trimmed)) return true;
  if (CONTINUATION_START_PATTERN.test(trimmed)) return true;
  if (TRAILING_FOLLOWUP_PATTERN.test(trimmed)) return true;
  if (
    PREPOSITIONAL_FRAGMENT_START_PATTERN.test(trimmed) &&
    !QUESTION_STRUCTURE_PATTERN.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function formatHistoryForPrompt(history: ChatHistoryMessage[]): string {
  if (history.length === 0) return "";

  const lines = history.map(
    (msg) =>
      `${msg.role === "user" ? "Customer" : "Assistant"}: ${msg.content}`
  );
  return `Conversation History (for resolving references like "it" or "that" ONLY — NOT factual evidence):\n${lines.join("\n")}\n\n`;
}

function buildEvidencePrompt(
  question: string,
  matches: SearchMatch[],
  history: ChatHistoryMessage[]
): string {
  const evidenceBlocks = matches
    .map(
      (match, index) =>
        `[Source ${index + 1}]\nFile: ${match.fileName} (Category: ${match.category}, Chunk: ${match.chunkIndex})\nContent:\n${match.text}`
    )
    .join("\n\n---\n\n");

  return [
    formatHistoryForPrompt(history) +
      `Knowledge Base Excerpts:\n\n${evidenceBlocks}`,
    `\nCustomer Question:\n${question}`,
  ].join("\n");
}

function parseModelJson<T extends object>(rawText: string): T | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as T;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates model-returned 1-based source numbers against actual retrieved chunks.
 * Any fabricated or out-of-range index is ignored by the server.
 */
function validateCitedSources(
  rawCitedSources: unknown,
  matches: SearchMatch[]
): AnswerSource[] {
  if (!Array.isArray(rawCitedSources)) {
    return [];
  }

  const seenKeys = new Set<string>();
  const verified: AnswerSource[] = [];

  for (const item of rawCitedSources) {
    if (typeof item !== "number" || !Number.isInteger(item)) {
      continue;
    }
    if (item < 1 || item > matches.length) {
      continue;
    }

    const match = matches[item - 1];
    const dedupeKey = `${match.documentId}:${match.chunkIndex}`;
    if (seenKeys.has(dedupeKey)) {
      continue;
    }

    seenKeys.add(dedupeKey);
    verified.push({
      documentId: match.documentId,
      title: match.title,
      fileName: match.fileName,
      category: match.category,
      chunkIndex: match.chunkIndex,
      score: match.score,
    });
  }

  return verified;
}

function linkAbortSignal(
  controller: AbortController,
  externalSignal?: AbortSignal
): () => void {
  if (!externalSignal) return () => {};
  if (externalSignal.aborted) {
    controller.abort();
    return () => {};
  }
  const onAbort = () => controller.abort();
  externalSignal.addEventListener("abort", onAbort, { once: true });
  return () => externalSignal.removeEventListener("abort", onAbort);
}

async function callOllamaChat(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  options: { jsonFormat?: boolean; signal?: AbortSignal } = {}
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  const unlink = linkAbortSignal(controller, options.signal);

  try {
    const response = await fetch(OLLAMA_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages,
        stream: false,
        think: false,
        ...(options.jsonFormat ? { format: "json" } : {}),
        options: {
          temperature: 0,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AnswerServiceError(
        "The AI service could not process your request.",
        502
      );
    }

    const data = (await response.json()) as OllamaChatChunk;
    const rawContent = data?.message?.content;

    if (typeof rawContent !== "string" || rawContent.trim().length === 0) {
      throw new AnswerServiceError(
        "The AI service returned an empty response.",
        502
      );
    }

    return rawContent.trim();
  } catch (error) {
    if (error instanceof AnswerServiceError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new AnswerServiceError(
        "The AI request timed out. Please try again.",
        504
      );
    }

    if (error instanceof TypeError) {
      throw new AnswerServiceError(
        "AI service is unavailable. Please ensure Ollama is running.",
        503
      );
    }

    throw new AnswerServiceError(
      "An unexpected error occurred while generating a response.",
      500
    );
  } finally {
    clearTimeout(timeoutId);
    unlink();
  }
}

/**
 * Checks whether a question is self-contained (or resolvable via history),
 * or whether it lacks enough context and needs clarification from the user.
 */
async function analyzeQuestionContext(
  question: string,
  history: ChatHistoryMessage[],
  signal?: AbortSignal
): Promise<
  | { kind: "clear"; searchQuery: string; usedHistory: boolean }
  | { kind: "ambiguous"; clarification: string }
> {
  if (history.length === 0 && hasNoConcreteSubject(question)) {
    return {
      kind: "ambiguous",
      clarification: DEFAULT_CLARIFICATION_QUESTION,
    };
  }

  // Self-contained questions skip history rewriting even in multi-turn chats.
  if (!needsContextResolution(question)) {
    return { kind: "clear", searchQuery: question, usedHistory: false };
  }

  const historyLines =
    history.length > 0
      ? history
          .map(
            (msg) =>
              `${msg.role === "user" ? "Customer" : "Assistant"}: ${msg.content}`
          )
          .join("\n")
      : "(None)";

  const rawAnalysis = await callOllamaChat(
    [
      {
        role: "system",
        content: [
          "You analyze customer support questions before searching a knowledge base.",
          "Step 1: Look at Conversation History and the Latest Question.",
          "Step 2: If the Latest Question is already self-contained and clear on its own (even if its topic completely differs from Conversation History), set status to \"clear\" and keep it as standaloneQuery.",
          "Step 3: If the Latest Question is a follow-up (using pronouns like 'it', 'that', 'this', 'they', 'them', OR an elliptical continuation like 'And for annual plans?' or 'What about ...?') AND Conversation History supplies the topic, rewrite it into a full standaloneQuery with status \"clear\".",
          "Example (pronoun follow-up): History mentions annual prorated billing; Latest Question 'How is that calculated?' -> {\"status\":\"clear\",\"standaloneQuery\":\"How is prorated billing calculated for annual plans?\",\"clarificationQuestion\":\"\"}.",
          "Example (implicit follow-up): History mentions mid-cycle seat billing; Latest Question 'And for annual plans?' -> {\"status\":\"clear\",\"standaloneQuery\":\"How does mid-cycle seat billing work for annual plans?\",\"clarificationQuestion\":\"\"}.",
          "Example (clear standalone or topic switch): History mentions free trial; Latest Question 'Is it possible to cancel anytime?' -> {\"status\":\"clear\",\"standaloneQuery\":\"Is it possible to cancel a subscription anytime?\",\"clarificationQuestion\":\"\"}.",
          "Example (no history, unclear): History is (None); Latest Question 'Can we change that?' -> {\"status\":\"ambiguous\",\"standaloneQuery\":\"\",\"clarificationQuestion\":\"Could you clarify what setting or feature you want to change?\"}.",
          "Never mark a question \"ambiguous\" just because its topic differs from Conversation History.",
          "Mark status as \"ambiguous\" ONLY when there is truly no identifiable subject in either the Latest Question or Conversation History.",
          'Respond ONLY with JSON: {"status": "clear" | "ambiguous", "standaloneQuery": string, "clarificationQuestion": string}.',
        ].join("\n"),
      },
      {
        role: "user",
        content: `Conversation History:\n${historyLines}\n\nLatest Question:\n${question}`,
      },
    ],
    { jsonFormat: true, signal }
  );

  const parsed = parseModelJson<QuestionAnalysisOutput>(rawAnalysis);
  if (parsed?.status === "ambiguous") {
    const clarification =
      typeof parsed.clarificationQuestion === "string" &&
      parsed.clarificationQuestion.trim().length > 0
        ? parsed.clarificationQuestion.trim()
        : DEFAULT_CLARIFICATION_QUESTION;
    return { kind: "ambiguous", clarification };
  }

  const standalone =
    typeof parsed?.standaloneQuery === "string" &&
    parsed.standaloneQuery.trim().length > 0 &&
    parsed.standaloneQuery.trim().length <= MAX_SEARCH_QUERY_LENGTH
      ? parsed.standaloneQuery.trim()
      : question;

  return {
    kind: "clear",
    searchQuery: standalone,
    usedHistory: history.length > 0,
  };
}

async function generateGroundedReply(
  question: string,
  matches: SearchMatch[],
  history: ChatHistoryMessage[]
): Promise<{ answer: string; sources: AnswerSource[] }> {
  const systemPrompt = [
    "You are SupportPilot, a strict customer support assistant.",
    "Conversation History may be included ONLY to help you understand follow-up references like 'it', 'that', or 'them' in the Customer Question.",
    "NEVER treat Conversation History as factual evidence. Every factual claim in your answer MUST come ONLY from the numbered Knowledge Base Excerpts.",
    "Do NOT use outside knowledge, assumptions, or details not written in the Knowledge Base Excerpts.",
    `If the Knowledge Base Excerpts do not contain enough evidence to answer the Customer Question accurately, set "status" to "not_found", "answer" to "${NOT_FOUND_ANSWER}", and "citedSources" to [].`,
    'If the Knowledge Base Excerpts DO contain the answer, set "status" to "answered", write a concise and helpful "answer" based solely on the excerpts, and set "citedSources" to an array of the 1-based source numbers you used (for example [1] or [1, 2]).',
    'Respond ONLY with a valid JSON object: {"status": "answered" | "not_found", "answer": string, "citedSources": number[]}.',
  ].join("\n");

  const rawContent = await callOllamaChat(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: buildEvidencePrompt(question, matches, history) },
    ],
    { jsonFormat: true }
  );

  const parsed = parseModelJson<ModelGroundedOutput>(rawContent);
  if (!parsed) {
    throw new AnswerServiceError(
      "The AI service returned an unreadable response format.",
      502
    );
  }

  const answerText =
    typeof parsed.answer === "string" ? parsed.answer.trim() : "";

  const isAnswered =
    parsed.status === "answered" ||
    (parsed.status === undefined && parsed.found === true);

  const indicatesMissing =
    !isAnswered ||
    answerText.length === 0 ||
    answerText.toLowerCase().includes("couldn't find this information");

  if (indicatesMissing) {
    return {
      answer: NOT_FOUND_ANSWER,
      sources: [],
    };
  }

  const verifiedSources = validateCitedSources(parsed.citedSources, matches);
  if (verifiedSources.length === 0) {
    return {
      answer: NOT_FOUND_ANSWER,
      sources: [],
    };
  }

  return {
    answer: answerText,
    sources: verifiedSources,
  };
}

function extractTrailingSources(
  rawText: string,
  matches: SearchMatch[]
): { answer: string; sources: AnswerSource[] } {
  const markerMatch = rawText.match(/\[\[SOURCES\s*:([^\]]*)\]\]/i);
  const cleanedAnswer = rawText
    .replace(/\s*\[\[SOURCES[\s\S]*$/i, "")
    .trim();

  const indicatesMissing =
    cleanedAnswer.length === 0 ||
    cleanedAnswer.toLowerCase().includes("couldn't find this information") ||
    cleanedAnswer.toLowerCase().includes("not mentioned in the knowledge base") ||
    cleanedAnswer.toLowerCase().includes("does not mention");

  if (indicatesMissing) {
    return {
      answer: NOT_FOUND_ANSWER,
      sources: [],
    };
  }

  const parsedNums = markerMatch
    ? markerMatch[1]
        .split(",")
        .map((part) => Number.parseInt(part.trim(), 10))
        .filter((num) => Number.isInteger(num))
    : [];

  const verifiedSources = validateCitedSources(parsedNums, matches);
  if (verifiedSources.length === 0) {
    return {
      answer: NOT_FOUND_ANSWER,
      sources: [],
    };
  }

  return {
    answer: cleanedAnswer,
    sources: verifiedSources,
  };
}

function createSingleMessageNdjsonResponse(
  answer: string,
  sources: AnswerSource[]
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const deltaLine = `${JSON.stringify({ type: "delta", text: answer })}\n`;
      const doneLine = `${JSON.stringify({ type: "done", answer, sources })}\n`;
      controller.enqueue(encoder.encode(deltaLine));
      controller.enqueue(encoder.encode(doneLine));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

async function createStreamingAnswerResponse(
  question: string,
  matches: SearchMatch[],
  history: ChatHistoryMessage[],
  requestSignal: AbortSignal
): Promise<Response> {
  const systemPrompt = [
    "You are SupportPilot, a strict customer support assistant.",
    "Conversation History may be included ONLY to help you understand follow-up references like 'it', 'that', or 'them' in the Customer Question.",
    "NEVER treat Conversation History as factual evidence. Every factual claim in your answer MUST come ONLY from the numbered Knowledge Base Excerpts.",
    "Do NOT use outside knowledge, assumptions, or details not written in the Knowledge Base Excerpts.",
    "NEVER guess 'Yes' or 'No' when a topic is simply absent from the Knowledge Base Excerpts.",
    "Focus strictly on what the Customer Question asks; omit unrelated facts from the excerpts.",
    `If NONE of the excerpts contain an answer to the question (for example, an unmentioned payment method or missing topic), respond ONLY with the exact sentence: "${NOT_FOUND_ANSWER}" and do NOT add [[SOURCES: ...]].`,
    `Otherwise, write a concise answer based solely on the excerpts, NEVER append "${NOT_FOUND_ANSWER}", and on a final separate line at the very end write ONLY: [[SOURCES: 1]] (listing the 1-based source numbers you used).`,
  ].join("\n");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  const unlink = linkAbortSignal(controller, requestSignal);

  let ollamaResponse: Response;
  try {
    ollamaResponse = await fetch(OLLAMA_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: buildEvidencePrompt(question, matches, history),
          },
        ],
        stream: true,
        think: false,
        options: {
          temperature: 0,
        },
      }),
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timeoutId);
    unlink();

    if (error instanceof Error && error.name === "AbortError") {
      return Response.json(
        { error: "The AI request timed out. Please try again." },
        { status: 504 }
      );
    }

    if (error instanceof TypeError) {
      return Response.json(
        { error: "AI service is unavailable. Please ensure Ollama is running." },
        { status: 503 }
      );
    }

    return Response.json(
      { error: "An unexpected error occurred while starting the response." },
      { status: 500 }
    );
  }

  if (!ollamaResponse.ok || !ollamaResponse.body) {
    clearTimeout(timeoutId);
    unlink();
    return Response.json(
      { error: "The AI service could not process your request." },
      { status: 502 }
    );
  }

  const upstreamReader = ollamaResponse.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(streamController) {
      const sendEvent = (event: AnswerStreamEvent) => {
        streamController.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      let lineBuffer = "";
      let rawAccumulated = "";
      let emittedLength = 0;
      let streamDone = false;

      const flushSafeDelta = (flushToMarker: boolean) => {
        const markerIndex = rawAccumulated.search(/\[\[SOURCES/i);
        const safeEnd =
          markerIndex >= 0
            ? markerIndex
            : flushToMarker
            ? rawAccumulated.length
            : Math.max(0, rawAccumulated.length - STREAM_MARKER_HOLD_CHARS);

        if (safeEnd > emittedLength) {
          const delta = rawAccumulated.slice(emittedLength, safeEnd);
          emittedLength = safeEnd;
          if (delta.length > 0) {
            sendEvent({ type: "delta", text: delta });
          }
        }
      };

      const processNdjsonLine = (line: string) => {
        const trimmedLine = line.trim();
        if (!trimmedLine) return;

        let parsed: OllamaChatChunk;
        try {
          parsed = JSON.parse(trimmedLine) as OllamaChatChunk;
        } catch {
          throw new AnswerServiceError(
            "The AI stream returned malformed data.",
            502
          );
        }

        // Only forward message.content; ignore message.thinking or metadata fields
        if (typeof parsed?.message?.content === "string") {
          rawAccumulated += parsed.message.content;
          flushSafeDelta(false);
        }

        if (parsed?.done === true) {
          streamDone = true;
        }
      };

      try {
        while (true) {
          const { value, done } = await upstreamReader.read();
          if (done) {
            lineBuffer += decoder.decode();
            if (lineBuffer.trim().length > 0) {
              processNdjsonLine(lineBuffer);
            }
            break;
          }

          lineBuffer += decoder.decode(value, { stream: true });
          const lines = lineBuffer.split("\n");
          // Keep the last partial line in buffer until the next chunk completes it
          lineBuffer = lines.pop() ?? "";

          for (const line of lines) {
            processNdjsonLine(line);
          }

          if (streamDone) {
            break;
          }
        }

        if (!streamDone && rawAccumulated.trim().length === 0) {
          throw new AnswerServiceError(
            "The AI service returned an empty response.",
            502
          );
        }

        if (!streamDone) {
          throw new AnswerServiceError(
            "The AI stream ended unexpectedly before completion.",
            502
          );
        }

        flushSafeDelta(true);
        const finalResult = extractTrailingSources(rawAccumulated, matches);
        sendEvent({
          type: "done",
          answer: finalResult.answer,
          sources: finalResult.sources,
        });
        streamController.close();
      } catch (error) {
        if (requestSignal.aborted) {
          streamController.close();
          return;
        }

        const errorMsg =
          error instanceof AnswerServiceError
            ? error.message
            : error instanceof Error && error.name === "AbortError"
            ? "The AI request timed out. Please try again."
            : "The AI response stream was interrupted. Please try again.";

        try {
          sendEvent({ type: "error", error: errorMsg });
          streamController.close();
        } catch {
          // Stream may already be closed if client disconnected
        }
      } finally {
        clearTimeout(timeoutId);
        unlink();
        try {
          await upstreamReader.cancel();
        } catch {
          // Ignore reader cancel errors
        }
      }
    },
    cancel() {
      controller.abort();
      clearTimeout(timeoutId);
      unlink();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

/**
 * POST /api/knowledge/answer
 * Supports both standard JSON (`stream: false` / omitted) and real NDJSON streaming
 * (`stream: true`) with conversation memory, ambiguity detection, and validated citations.
 */
export async function POST(request: Request) {
  let body: AnswerRequestBody;
  try {
    body = (await request.json()) as AnswerRequestBody;
  } catch {
    return Response.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const rawQuestion =
    typeof body?.question === "string" ? body.question : body?.query;
  if (typeof rawQuestion !== "string") {
    return Response.json(
      { error: "A question string is required." },
      { status: 400 }
    );
  }

  const trimmedQuestion = rawQuestion.trim();
  if (trimmedQuestion.length === 0) {
    return Response.json(
      { error: "Question cannot be empty." },
      { status: 400 }
    );
  }

  if (trimmedQuestion.length > MAX_SEARCH_QUERY_LENGTH) {
    return Response.json(
      {
        error: `Question must be ${MAX_SEARCH_QUERY_LENGTH} characters or fewer.`,
      },
      { status: 400 }
    );
  }

  const historyValidation = validateHistory(body?.history);
  if (!historyValidation.ok) {
    return Response.json({ error: historyValidation.error }, { status: 400 });
  }
  const history = historyValidation.history;
  const shouldStream = body?.stream === true;

  // 1. Check for ambiguity and resolve follow-up references when needed
  let retrievalQuery = trimmedQuestion;
  let effectiveHistory: ChatHistoryMessage[] = [];
  try {
    const analysis = await analyzeQuestionContext(
      trimmedQuestion,
      history,
      request.signal
    );
    if (analysis.kind === "ambiguous") {
      return shouldStream
        ? createSingleMessageNdjsonResponse(analysis.clarification, [])
        : Response.json({
            answer: analysis.clarification,
            sources: [],
          });
    }
    retrievalQuery = analysis.searchQuery;
    effectiveHistory = analysis.usedHistory ? history : [];
  } catch (error) {
    if (error instanceof AnswerServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json(
      { error: "Failed to analyze question context." },
      { status: 500 }
    );
  }

  // 2. Retrieve top 4 matching document chunks (without an arbitrary cutoff)
  let matches: SearchMatch[];
  try {
    matches = await searchKnowledgeBase(retrievalQuery, DEFAULT_TOP_K);
  } catch (error) {
    if (error instanceof SearchServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json(
      { error: "Failed to search the knowledge base." },
      { status: 500 }
    );
  }

  if (matches.length === 0) {
    return shouldStream
      ? createSingleMessageNdjsonResponse(NOT_FOUND_ANSWER, [])
      : Response.json({
          answer: NOT_FOUND_ANSWER,
          sources: [],
        });
  }

  // 3. Stream or return complete grounded response from Qwen3 1.7B
  if (shouldStream) {
    return createStreamingAnswerResponse(
      retrievalQuery,
      matches,
      effectiveHistory,
      request.signal
    );
  }

  try {
    const result = await generateGroundedReply(
      retrievalQuery,
      matches,
      effectiveHistory
    );
    return Response.json(result);
  } catch (error) {
    if (error instanceof AnswerServiceError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json(
      { error: "An unexpected error occurred while generating an answer." },
      { status: 500 }
    );
  }
}

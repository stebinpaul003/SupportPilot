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
const NOT_FOUND_ANSWER =
  "I couldn't find this information in the knowledge base.";
const DEFAULT_CLARIFICATION_QUESTION =
  "Could you please clarify what specific topic, feature, or issue you're asking about?";

const DANGLING_REFERENCE_PATTERN =
  /\b(it|its|that|this|those|these|they|them|their|there)\b/i;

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
}

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

interface OllamaChatResponse {
  message?: {
    content?: unknown;
  };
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

function looksPotentiallyAmbiguous(question: string): boolean {
  const wordCount = question.trim().split(/\s+/).length;
  return wordCount <= 4 || DANGLING_REFERENCE_PATTERN.test(question);
}

/**
 * Catches obviously underspecified queries when there is no conversation history
 * (for example: "What about it?", "Tell me more", or "How is that calculated?").
 */
function hasNoConcreteSubjectWithoutHistory(question: string): boolean {
  const words = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return true;

  const substantiveWords = words.filter((w) => !GENERIC_FILLER_WORDS.has(w));
  return substantiveWords.length === 0;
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

async function callOllamaChat(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  options: { jsonFormat?: boolean } = {}
): Promise<string> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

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

    const data = (await response.json()) as OllamaChatResponse;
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
  }
}

/**
 * Checks whether a question is self-contained (or resolvable via history),
 * or whether it lacks enough context and needs clarification from the user.
 */
async function analyzeQuestionContext(
  question: string,
  history: ChatHistoryMessage[]
): Promise<
  | { kind: "clear"; searchQuery: string }
  | { kind: "ambiguous"; clarification: string }
> {
  if (history.length === 0 && hasNoConcreteSubjectWithoutHistory(question)) {
    return {
      kind: "ambiguous",
      clarification: DEFAULT_CLARIFICATION_QUESTION,
    };
  }

  if (history.length === 0 && !looksPotentiallyAmbiguous(question)) {
    return { kind: "clear", searchQuery: question };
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
          "Step 2: If the Latest Question uses a pronoun ('it', 'that', 'this', 'they', 'them') AND Conversation History mentions the topic, replace the pronoun with that topic so status is \"clear\".",
          "Example (with history): History mentions annual prorated billing; Latest Question 'How is that calculated?' -> {\"status\":\"clear\",\"standaloneQuery\":\"How is prorated billing calculated for annual plans?\",\"clarificationQuestion\":\"\"}.",
          "Example (no history, unclear): History is (None); Latest Question 'Can we change that?' -> {\"status\":\"ambiguous\",\"standaloneQuery\":\"\",\"clarificationQuestion\":\"Could you clarify what setting or feature you want to change?\"}.",
          "Example (clear standalone): Latest Question 'Is it true that annual plans are prorated?' -> {\"status\":\"clear\",\"standaloneQuery\":\"Is it true that annual plans are prorated?\",\"clarificationQuestion\":\"\"}.",
          "Mark status as \"ambiguous\" ONLY when there is truly no identifiable subject in either the Latest Question or Conversation History.",
          'Respond ONLY with JSON: {"status": "clear" | "ambiguous", "standaloneQuery": string, "clarificationQuestion": string}.',
        ].join("\n"),
      },
      {
        role: "user",
        content: `Conversation History:\n${historyLines}\n\nLatest Question:\n${question}`,
      },
    ],
    { jsonFormat: true }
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

  return { kind: "clear", searchQuery: standalone };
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
    'If the Customer Question is too vague or ambiguous even with Conversation History (e.g. unclear pronoun with no clear subject), set "status" to "ambiguous", write a short polite clarification question in "answer", and set "citedSources" to [].',
    `If the Customer Question is clear, but the Knowledge Base Excerpts do not contain enough evidence to answer it accurately, set "status" to "not_found", "answer" to "${NOT_FOUND_ANSWER}", and "citedSources" to [].`,
    'If the Knowledge Base Excerpts DO contain the answer, set "status" to "answered", write a concise and helpful "answer" based solely on the excerpts, and set "citedSources" to an array of the 1-based source numbers you used (for example [1] or [1, 2]).',
    'Respond ONLY with a valid JSON object: {"status": "answered" | "not_found" | "ambiguous", "answer": string, "citedSources": number[]}.',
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

  if (parsed.status === "ambiguous") {
    return {
      answer: answerText || DEFAULT_CLARIFICATION_QUESTION,
      sources: [],
    };
  }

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

/**
 * POST /api/knowledge/answer
 * Optionally uses up to 6 recent conversation messages to resolve follow-up
 * references, asks for clarification on ambiguous queries, retrieves top 4
 * matching chunks, and returns a grounded answer with validated citations.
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

  // 1. Check for ambiguity and resolve follow-up references when needed
  let retrievalQuery = trimmedQuestion;
  try {
    const analysis = await analyzeQuestionContext(trimmedQuestion, history);
    if (analysis.kind === "ambiguous") {
      return Response.json({
        answer: analysis.clarification,
        sources: [],
      });
    }
    retrievalQuery = analysis.searchQuery;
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
    return Response.json({
      answer: NOT_FOUND_ANSWER,
      sources: [],
    });
  }

  // 3. Ask Qwen3 1.7B to answer strictly from the retrieved evidence
  try {
    const result = await generateGroundedReply(
      trimmedQuestion,
      matches,
      history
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

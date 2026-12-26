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
const NOT_FOUND_ANSWER =
  "I couldn't find this information in the knowledge base.";

interface AnswerRequestBody {
  question?: unknown;
  query?: unknown;
}

interface OllamaChatResponse {
  message?: {
    content?: unknown;
  };
}

interface ModelGroundedOutput {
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

function buildEvidencePrompt(question: string, matches: SearchMatch[]): string {
  const evidenceBlocks = matches
    .map(
      (match, index) =>
        `[Source ${index + 1}]\nFile: ${match.fileName} (Category: ${match.category}, Chunk: ${match.chunkIndex})\nContent:\n${match.text}`
    )
    .join("\n\n---\n\n");

  return [
    `Knowledge Base Excerpts:\n\n${evidenceBlocks}`,
    `\nCustomer Question:\n${question}`,
  ].join("\n");
}

function parseModelJson(rawText: string): ModelGroundedOutput | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as ModelGroundedOutput;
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

async function generateGroundedReply(
  question: string,
  matches: SearchMatch[]
): Promise<{ answer: string; sources: AnswerSource[] }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);

  const systemPrompt = [
    "You are SupportPilot, a strict customer support assistant.",
    "Answer the customer's question ONLY using facts explicitly stated in the numbered Knowledge Base Excerpts.",
    "Do NOT use outside knowledge, assumptions, or details not written in the excerpts.",
    `If the excerpts do not contain enough evidence to answer the question accurately, set "found" to false, "answer" to "${NOT_FOUND_ANSWER}", and "citedSources" to [].`,
    'If the excerpts DO contain the answer, set "found" to true, write a concise and helpful "answer" based solely on the excerpts, and set "citedSources" to an array of the 1-based source numbers you used (for example [1] or [1, 2]).',
    'Respond ONLY with a valid JSON object: {"found": boolean, "answer": string, "citedSources": number[]}.',
  ].join("\n");

  try {
    const response = await fetch(OLLAMA_CHAT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: buildEvidencePrompt(question, matches) },
        ],
        stream: false,
        think: false,
        format: "json",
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

    const parsed = parseModelJson(rawContent);
    if (!parsed) {
      throw new AnswerServiceError(
        "The AI service returned an unreadable response format.",
        502
      );
    }

    const answerText =
      typeof parsed.answer === "string" ? parsed.answer.trim() : "";
    const indicatesMissing =
      parsed.found !== true ||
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
      "An unexpected error occurred while generating a grounded answer.",
      500
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * POST /api/knowledge/answer
 * Retrieves the top 4 matching chunks and asks Qwen3 1.7B to answer strictly
 * from that evidence, returning server-validated source citations.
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

  // 1. Retrieve top 4 matching document chunks (without an arbitrary cutoff)
  let matches: SearchMatch[];
  try {
    matches = await searchKnowledgeBase(trimmedQuestion, DEFAULT_TOP_K);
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

  // 2. Ask Qwen3 1.7B to answer strictly from the retrieved evidence
  try {
    const result = await generateGroundedReply(trimmedQuestion, matches);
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

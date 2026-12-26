import {
  readKnowledgeIndex,
  type IndexedDocumentMeta,
} from "@/lib/knowledge/storage";
import { cosineSimilarity, isValidVector } from "@/lib/knowledge/similarity";
import type { DocumentCategory } from "@/types/support";

const OLLAMA_EMBED_URL = "http://127.0.0.1:11434/api/embed";
const EMBEDDING_MODEL = "embeddinggemma";
const EMBED_TIMEOUT_MS = 30_000;
export const MAX_SEARCH_QUERY_LENGTH = 2000;
export const DEFAULT_TOP_K = 4;

interface OllamaEmbedResponse {
  embeddings?: unknown;
}

export interface SearchMatch {
  documentId: string;
  title: string;
  fileName: string;
  category: DocumentCategory;
  chunkIndex: number;
  text: string;
  score: number;
}

export class SearchServiceError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function generateQueryEmbedding(query: string): Promise<number[]> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), EMBED_TIMEOUT_MS);

  try {
    const response = await fetch(OLLAMA_EMBED_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: query,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new SearchServiceError(
        "The embedding service could not process your search query.",
        502
      );
    }

    const data = (await response.json()) as OllamaEmbedResponse;
    const vector = Array.isArray(data?.embeddings)
      ? data.embeddings[0]
      : undefined;

    if (!isValidVector(vector)) {
      throw new SearchServiceError(
        "The embedding service returned an invalid query vector.",
        502
      );
    }

    return vector;
  } catch (error) {
    if (error instanceof SearchServiceError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new SearchServiceError(
        "The search embedding request timed out. Please try again.",
        504
      );
    }

    if (error instanceof TypeError) {
      throw new SearchServiceError(
        "Embedding service is unavailable. Please ensure Ollama is running.",
        503
      );
    }

    throw new SearchServiceError(
      "An unexpected error occurred while searching the knowledge base.",
      500
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Finds the top K matching chunks from the local knowledge base index
 * using cosine similarity without applying an arbitrary score cutoff.
 */
export async function searchKnowledgeBase(
  query: string,
  topK = DEFAULT_TOP_K
): Promise<SearchMatch[]> {
  let index;
  try {
    index = await readKnowledgeIndex();
  } catch {
    throw new SearchServiceError(
      "Unable to read the knowledge base index.",
      500
    );
  }

  if (index.documents.length === 0 || index.chunks.length === 0) {
    return [];
  }

  const queryVector = await generateQueryEmbedding(query);

  const docById = new Map<string, IndexedDocumentMeta>(
    index.documents.map((doc) => [doc.id, doc])
  );

  const scoredMatches: Array<{ match: SearchMatch; rawScore: number }> = [];

  for (const chunk of index.chunks) {
    if (
      !chunk ||
      typeof chunk.documentId !== "string" ||
      typeof chunk.text !== "string" ||
      typeof chunk.chunkIndex !== "number"
    ) {
      continue;
    }

    const doc = docById.get(chunk.documentId);
    if (!doc) continue;

    // Safely skips malformed or wrong-dimension stored vectors
    const score = cosineSimilarity(queryVector, chunk.embedding);
    if (score === null) continue;

    scoredMatches.push({
      rawScore: score,
      match: {
        documentId: doc.id,
        title: doc.title,
        fileName: doc.fileName,
        category: doc.category,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
        score: Number(score.toFixed(4)),
      },
    });
  }

  scoredMatches.sort((a, b) => b.rawScore - a.rawScore);
  return scoredMatches.slice(0, topK).map((entry) => entry.match);
}

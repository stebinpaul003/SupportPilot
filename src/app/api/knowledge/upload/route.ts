import path from "node:path";
import { chunkText } from "@/lib/knowledge/chunkText";
import {
  extractPdfText,
  MAX_PDF_FILE_SIZE_BYTES,
  PdfExtractionError,
} from "@/lib/knowledge/extractPdfText";
import {
  createSafeDocumentId,
  saveDocumentToIndex,
  type IndexedChunk,
  type IndexedDocumentMeta,
} from "@/lib/knowledge/storage";
import type { DocumentCategory } from "@/types/support";

// Next.js Route Handlers run in the Node.js runtime by default with cacheComponents enabled.

const OLLAMA_EMBED_URL = "http://127.0.0.1:11434/api/embed";
const EMBEDDING_MODEL = "embeddinggemma";
const MAX_TEXT_FILE_SIZE_BYTES = 512 * 1024; // 512 KB for .txt and .md
const EMBED_BATCH_SIZE = 16;
const EMBED_TIMEOUT_MS = 60_000;

const VALID_CATEGORIES = new Set<DocumentCategory>([
  "Billing",
  "Onboarding",
  "API & SDK",
  "Security",
  "Troubleshooting",
]);

interface OllamaEmbedResponse {
  embeddings?: unknown;
}

class EmbeddingError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function toDisplayTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, "");
  const cleaned = withoutExt.replace(/[-_]+/g, " ").trim();
  if (!cleaned) return "Untitled Document";
  return cleaned.replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Sends a single batch of text chunks to Ollama and validates every returned vector.
 */
async function embedBatch(
  batch: string[],
  expectedDimension: number | null
): Promise<{ vectors: number[][]; dimension: number }> {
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
        input: batch,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new EmbeddingError(
        "The embedding service could not process this document.",
        502
      );
    }

    const data = (await response.json()) as OllamaEmbedResponse;
    if (!Array.isArray(data?.embeddings) || data.embeddings.length !== batch.length) {
      throw new EmbeddingError(
        "The embedding service returned an unexpected number of vectors.",
        502
      );
    }

    let dimension = expectedDimension;
    const validatedVectors: number[][] = [];

    for (const rawVector of data.embeddings) {
      if (!Array.isArray(rawVector) || rawVector.length === 0) {
        throw new EmbeddingError(
          "The embedding service returned an empty vector.",
          502
        );
      }

      if (dimension === null) {
        dimension = rawVector.length;
      } else if (rawVector.length !== dimension) {
        throw new EmbeddingError(
          "The embedding service returned inconsistent vector dimensions.",
          502
        );
      }

      const validNumbers = rawVector.every(
        (value): value is number =>
          typeof value === "number" && Number.isFinite(value)
      );
      if (!validNumbers) {
        throw new EmbeddingError(
          "The embedding service returned invalid numeric values.",
          502
        );
      }

      validatedVectors.push(rawVector);
    }

    return {
      vectors: validatedVectors,
      dimension: dimension ?? 0,
    };
  } catch (error) {
    if (error instanceof EmbeddingError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new EmbeddingError(
        "The embedding request timed out. Please try again.",
        504
      );
    }

    if (error instanceof TypeError) {
      throw new EmbeddingError(
        "Embedding service is unavailable. Please ensure Ollama is running.",
        503
      );
    }

    throw new EmbeddingError(
      "An unexpected error occurred while indexing this document.",
      500
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Generates embeddings for all chunks in batches before anything is written to disk.
 */
async function generateAllEmbeddings(chunks: string[]): Promise<number[][]> {
  const allVectors: number[][] = [];
  let expectedDimension: number | null = null;

  for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
    const batch = chunks.slice(i, i + EMBED_BATCH_SIZE);
    const result = await embedBatch(batch, expectedDimension);
    expectedDimension = result.dimension;
    allVectors.push(...result.vectors);
  }

  return allVectors;
}

/**
 * POST /api/knowledge/upload
 * Accepts a multipart upload (.pdf, .txt, or .md + category), extracts text,
 * splits it into chunks, embeds them with Ollama, and saves atomically.
 */
export async function POST(request: Request) {
  // 1. Parse multipart form data
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json(
      { error: "Invalid multipart form data." },
      { status: 400 }
    );
  }

  const rawFile = formData.get("file");
  const rawCategory = formData.get("category");

  // 2. Validate category
  if (
    typeof rawCategory !== "string" ||
    !VALID_CATEGORIES.has(rawCategory as DocumentCategory)
  ) {
    return Response.json(
      { error: "A valid document category is required." },
      { status: 400 }
    );
  }
  const category = rawCategory as DocumentCategory;

  // 3. Validate uploaded file presence, format, and size
  if (!(rawFile instanceof File)) {
    return Response.json(
      { error: "Please attach a document file to upload." },
      { status: 400 }
    );
  }

  // Strip any directory segments so filenames are never treated as filesystem paths
  const safeFileName = path.basename(rawFile.name || "").trim();
  const lowerName = safeFileName.toLowerCase();
  const isPdf = lowerName.endsWith(".pdf");
  const isMarkdown = lowerName.endsWith(".md");
  const isText = lowerName.endsWith(".txt");

  if (!isPdf && !isMarkdown && !isText) {
    return Response.json(
      {
        error:
          "Unsupported file format. Please upload a .pdf, .txt, or .md file.",
      },
      { status: 415 }
    );
  }

  if (rawFile.size === 0) {
    return Response.json(
      { error: "Uploaded file cannot be empty." },
      { status: 400 }
    );
  }

  if (isPdf && rawFile.size > MAX_PDF_FILE_SIZE_BYTES) {
    return Response.json(
      { error: "PDF file is too large. Maximum allowed size is 5 MB." },
      { status: 413 }
    );
  }

  if (!isPdf && rawFile.size > MAX_TEXT_FILE_SIZE_BYTES) {
    return Response.json(
      {
        error:
          "Text and Markdown files are too large. Maximum allowed size is 512 KB.",
      },
      { status: 413 }
    );
  }

  // 4. Extract text (PDF via unpdf, TXT/MD via UTF-8) and split into chunks
  let text: string;
  let pageCount: number | undefined;

  if (isPdf) {
    try {
      const pdfBytes = new Uint8Array(await rawFile.arrayBuffer());
      const extracted = await extractPdfText(pdfBytes);
      text = extracted.text;
      pageCount = extracted.pageCount;
    } catch (error) {
      if (error instanceof PdfExtractionError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      return Response.json(
        { error: "Failed to extract text from the uploaded PDF." },
        { status: 400 }
      );
    }
  } else {
    text = await rawFile.text();
  }

  const chunks = chunkText(text, { maxChars: 800, overlapChars: 120 });
  if (chunks.length === 0) {
    return Response.json(
      { error: "Uploaded file contains no readable text." },
      { status: 400 }
    );
  }

  // 5. Generate & validate all embeddings BEFORE writing anything to disk
  let vectors: number[][];
  try {
    vectors = await generateAllEmbeddings(chunks);
  } catch (error) {
    if (error instanceof EmbeddingError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return Response.json(
      { error: "Failed to generate embeddings for the document." },
      { status: 500 }
    );
  }

  // 6. Save metadata, chunk text, and embeddings atomically
  const documentId = createSafeDocumentId();
  const createdAt = new Date().toISOString();

  const documentMeta: IndexedDocumentMeta = {
    id: documentId,
    title: toDisplayTitle(safeFileName),
    fileName: safeFileName,
    fileType: isPdf ? "PDF" : isMarkdown ? "Markdown" : "TXT",
    category,
    sizeBytes: rawFile.size,
    chunkCount: chunks.length,
    ...(pageCount !== undefined ? { pageCount } : {}),
    createdAt,
  };

  const indexedChunks: IndexedChunk[] = chunks.map((chunkContent, index) => ({
    id: `${documentId}-chunk-${index}`,
    documentId,
    chunkIndex: index,
    text: chunkContent,
    embedding: vectors[index],
  }));

  try {
    await saveDocumentToIndex(documentMeta, indexedChunks);
  } catch {
    return Response.json(
      { error: "Failed to save the indexed document." },
      { status: 500 }
    );
  }

  // 7. Return document metadata and chunk count (never return embeddings)
  return Response.json(
    {
      document: documentMeta,
      indexedChunks: indexedChunks.length,
    },
    { status: 201 }
  );
}

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { DocumentCategory } from "@/types/support";

export interface IndexedDocumentMeta {
  id: string;
  title: string;
  fileName: string;
  fileType: "PDF" | "Markdown" | "TXT";
  category: DocumentCategory;
  sizeBytes: number;
  chunkCount: number;
  pageCount?: number;
  createdAt: string;
}

export interface IndexedChunk {
  id: string;
  documentId: string;
  chunkIndex: number;
  text: string;
  embedding: number[];
}

export interface KnowledgeIndex {
  version: 1;
  updatedAt: string;
  documents: IndexedDocumentMeta[];
  chunks: IndexedChunk[];
}

export type DeleteDocumentResult =
  | { deleted: false }
  | {
      deleted: true;
      document: IndexedDocumentMeta;
      removedChunksCount: number;
    };

const INDEX_DIR = path.join(process.cwd(), ".supportpilot", "knowledge-base");
const INDEX_FILE = path.join(INDEX_DIR, "index.json");

// In-process promise queue so concurrent uploads and deletions never overwrite each other
let indexWriteQueue: Promise<void> = Promise.resolve();

async function withIndexLock<T>(operation: () => Promise<T>): Promise<T> {
  const previous = indexWriteQueue;
  let release!: () => void;
  indexWriteQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

/**
 * Generates a safe internal document ID unrelated to the uploaded filename.
 */
export function createSafeDocumentId(): string {
  return `doc-${randomUUID()}`;
}

function createEmptyIndex(): KnowledgeIndex {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    documents: [],
    chunks: [],
  };
}

async function writeKnowledgeIndexAtomically(
  index: KnowledgeIndex
): Promise<void> {
  await mkdir(INDEX_DIR, { recursive: true });
  const tempFile = path.join(INDEX_DIR, `index.${randomUUID()}.tmp`);
  await writeFile(tempFile, JSON.stringify(index, null, 2), "utf8");
  await rename(tempFile, INDEX_FILE);
}

/**
 * Loads the local JSON knowledge index, or returns an empty index if none exists yet.
 */
export async function readKnowledgeIndex(): Promise<KnowledgeIndex> {
  try {
    const raw = await readFile(INDEX_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<KnowledgeIndex>;

    if (
      !parsed ||
      !Array.isArray(parsed.documents) ||
      !Array.isArray(parsed.chunks)
    ) {
      throw new Error("Knowledge index has an unexpected structure.");
    }

    return {
      version: 1,
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : new Date().toISOString(),
      documents: parsed.documents,
      chunks: parsed.chunks,
    };
  } catch (error) {
    // Only create a fresh index when the file does not exist yet
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return createEmptyIndex();
    }
    throw error;
  }
}

/**
 * Saves a complete document and all of its chunk vectors atomically.
 * Serialized with withIndexLock so concurrent uploads/deletes stay consistent.
 */
export async function saveDocumentToIndex(
  document: IndexedDocumentMeta,
  newChunks: IndexedChunk[]
): Promise<void> {
  return withIndexLock(async () => {
    const current = await readKnowledgeIndex();
    const updated: KnowledgeIndex = {
      version: 1,
      updatedAt: new Date().toISOString(),
      documents: [document, ...current.documents],
      chunks: [...current.chunks, ...newChunks],
    };

    await writeKnowledgeIndexAtomically(updated);
  });
}

/**
 * Deletes a document and all chunks linked to its ID atomically.
 * Returns { deleted: false } if no matching document exists.
 */
export async function deleteDocumentFromIndex(
  documentId: string
): Promise<DeleteDocumentResult> {
  return withIndexLock(async () => {
    const current = await readKnowledgeIndex();
    const targetDoc = current.documents.find((doc) => doc.id === documentId);

    if (!targetDoc) {
      return { deleted: false };
    }

    const remainingDocs = current.documents.filter(
      (doc) => doc.id !== documentId
    );
    const remainingChunks = current.chunks.filter(
      (chunk) => chunk.documentId !== documentId
    );
    const removedChunksCount = current.chunks.length - remainingChunks.length;

    const updated: KnowledgeIndex = {
      version: 1,
      updatedAt: new Date().toISOString(),
      documents: remainingDocs,
      chunks: remainingChunks,
    };

    await writeKnowledgeIndexAtomically(updated);

    return {
      deleted: true,
      document: targetDoc,
      removedChunksCount,
    };
  });
}

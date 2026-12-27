import {
  readKnowledgeIndex,
  type IndexedDocumentMeta,
} from "@/lib/knowledge/storage";

/**
 * GET /api/knowledge
 * Returns saved document metadata from the local knowledge index.
 * Never returns chunk text or embedding vectors.
 */
export async function GET() {
  try {
    const index = await readKnowledgeIndex();

    // Return strictly metadata fields (never chunk text or embeddings)
    // and deduplicate by document ID while preserving newest-first order.
    const seenIds = new Set<string>();
    const documents: IndexedDocumentMeta[] = [];

    for (const doc of index.documents) {
      if (!doc || typeof doc.id !== "string" || seenIds.has(doc.id)) {
        continue;
      }
      seenIds.add(doc.id);
      documents.push({
        id: doc.id,
        title: doc.title,
        fileName: doc.fileName,
        fileType: doc.fileType,
        category: doc.category,
        sizeBytes: doc.sizeBytes,
        chunkCount: doc.chunkCount,
        ...(typeof doc.pageCount === "number"
          ? { pageCount: doc.pageCount }
          : {}),
        createdAt: doc.createdAt,
      });
    }

    return Response.json({ documents });
  } catch {
    return Response.json(
      { error: "Unable to load saved knowledge base documents." },
      { status: 500 }
    );
  }
}

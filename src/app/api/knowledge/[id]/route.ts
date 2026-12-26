import { deleteDocumentFromIndex } from "@/lib/knowledge/storage";

/**
 * DELETE /api/knowledge/[id]
 * Removes a document and all of its associated chunks and embeddings from the local index.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const documentId = typeof id === "string" ? id.trim() : "";

  if (!documentId) {
    return Response.json(
      { error: "A valid document ID is required." },
      { status: 400 }
    );
  }

  try {
    const result = await deleteDocumentFromIndex(documentId);

    if (!result.deleted) {
      return Response.json({ error: "Document not found." }, { status: 404 });
    }

    return Response.json({
      deletedId: result.document.id,
      document: result.document,
      removedChunks: result.removedChunksCount,
    });
  } catch {
    return Response.json(
      { error: "Unable to delete the knowledge base document." },
      { status: 500 }
    );
  }
}

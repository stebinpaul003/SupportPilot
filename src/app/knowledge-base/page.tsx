"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Layers,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { DocumentTable } from "@/components/knowledge-base/DocumentTable";
import { UploadDropzone } from "@/components/knowledge-base/UploadDropzone";
import type {
  DocumentCategory,
  DocumentFileType,
  KnowledgeDocument,
} from "@/types/support";

const MAX_TEXT_FILE_SIZE_BYTES = 512 * 1024; // 512 KB for .txt and .md
const MAX_PDF_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB for .pdf

interface KnowledgeApiDocument {
  id: string;
  title: string;
  fileName: string;
  fileType: DocumentFileType;
  category: DocumentCategory;
  sizeBytes: number;
  chunkCount: number;
  pageCount?: number;
  createdAt: string;
}

interface KnowledgeListResponse {
  documents?: KnowledgeApiDocument[];
  error?: string;
}

interface UploadApiResponse {
  document?: KnowledgeApiDocument;
  indexedChunks?: number;
  error?: string;
}

interface DeleteApiResponse {
  deletedId?: string;
  removedChunks?: number;
  error?: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isSupportedFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return (
    lower.endsWith(".pdf") || lower.endsWith(".md") || lower.endsWith(".txt")
  );
}

function toKnowledgeDocument(doc: KnowledgeApiDocument): KnowledgeDocument {
  const pageNote =
    typeof doc.pageCount === "number"
      ? ` from ${doc.pageCount} ${doc.pageCount === 1 ? "page" : "pages"}`
      : "";

  return {
    id: doc.id,
    title: doc.title,
    fileName: doc.fileName,
    fileType: doc.fileType,
    category: doc.category,
    size: formatBytes(doc.sizeBytes),
    chunks: doc.chunkCount,
    status: "Indexed",
    updatedAt: new Date(doc.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
    summary: `Indexed ${doc.chunkCount} semantic ${
      doc.chunkCount === 1 ? "chunk" : "chunks"
    }${pageNote} into the Knowledge Base.`,
  };
}

/**
 * Merges incoming documents ahead of existing ones while preventing duplicate IDs.
 */
function mergeUniqueDocuments(
  incoming: KnowledgeDocument[],
  existing: KnowledgeDocument[]
): KnowledgeDocument[] {
  const seenIds = new Set<string>();
  const merged: KnowledgeDocument[] = [];

  for (const doc of [...incoming, ...existing]) {
    if (seenIds.has(doc.id)) continue;
    seenIds.add(doc.id);
    merged.push(doc);
  }

  return merged;
}

async function loadKnowledgeDocuments(): Promise<{
  documents: KnowledgeDocument[];
  error: string | null;
}> {
  try {
    const response = await fetch("/api/knowledge", {
      cache: "no-store",
    });

    let data: KnowledgeListResponse | null = null;
    try {
      data = (await response.json()) as KnowledgeListResponse;
    } catch {
      data = null;
    }

    if (!response.ok || !Array.isArray(data?.documents)) {
      return {
        documents: [],
        error: data?.error || "Unable to load saved knowledge base documents.",
      };
    }

    return {
      documents: data.documents.map(toKnowledgeDocument),
      error: null,
    };
  } catch {
    return {
      documents: [],
      error: "Network error while loading saved knowledge base documents.",
    };
  }
}

export default function KnowledgeBasePage() {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(
    null
  );
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingDeleteDoc, setPendingDeleteDoc] =
    useState<KnowledgeDocument | null>(null);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void loadKnowledgeDocuments().then((result) => {
      if (cancelled) return;
      if (result.error) {
        setLoadError(result.error);
      } else {
        setDocuments((prev) => mergeUniqueDocuments(result.documents, prev));
      }
      setIsLoadingDocs(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRetryLoad = async () => {
    setIsLoadingDocs(true);
    setLoadError(null);
    const result = await loadKnowledgeDocuments();
    if (result.error) {
      setLoadError(result.error);
    } else {
      setDocuments((prev) => mergeUniqueDocuments(result.documents, prev));
    }
    setIsLoadingDocs(false);
  };

  const handleFilesSelected = async (
    files: File[],
    category: DocumentCategory
  ) => {
    if (isUploading || files.length === 0) return;

    setIsUploading(true);
    setSuccessMessage(null);
    setErrorMessage(null);

    let uploadedCount = 0;
    let totalNewChunks = 0;
    const errors: string[] = [];

    // Upload sequentially so local index.json writes happen cleanly one at a time
    for (const file of files) {
      if (!isSupportedFile(file.name)) {
        errors.push(
          `${file.name}: Unsupported file format. Only .pdf, .txt, and .md files are supported.`
        );
        continue;
      }

      if (file.size === 0) {
        errors.push(`${file.name}: Uploaded file cannot be empty.`);
        continue;
      }

      const isPdf = file.name.toLowerCase().endsWith(".pdf");
      if (isPdf && file.size > MAX_PDF_FILE_SIZE_BYTES) {
        errors.push(
          `${file.name}: PDF file is too large. Maximum allowed size is 5 MB.`
        );
        continue;
      }

      if (!isPdf && file.size > MAX_TEXT_FILE_SIZE_BYTES) {
        errors.push(
          `${file.name}: File is too large. Maximum allowed size for .txt and .md is 512 KB.`
        );
        continue;
      }

      setUploadingFileName(file.name);

      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("category", category);

        const response = await fetch("/api/knowledge/upload", {
          method: "POST",
          body: formData,
        });

        let data: UploadApiResponse | null = null;
        try {
          data = (await response.json()) as UploadApiResponse;
        } catch {
          data = null;
        }

        if (!response.ok || !data?.document) {
          errors.push(
            `${file.name}: ${
              data?.error || "Unable to upload and index this document."
            }`
          );
          continue;
        }

        const indexedDoc = toKnowledgeDocument(data.document);
        setDocuments((prev) => mergeUniqueDocuments([indexedDoc], prev));
        uploadedCount += 1;
        totalNewChunks += indexedDoc.chunks;
      } catch {
        errors.push(
          `${file.name}: Network error while uploading to the knowledge base.`
        );
      }
    }

    setUploadingFileName(null);
    setIsUploading(false);

    if (uploadedCount > 0) {
      setSuccessMessage(
        `Indexed ${uploadedCount} ${
          uploadedCount === 1 ? "document" : "documents"
        } (${totalNewChunks} ${
          totalNewChunks === 1 ? "chunk" : "chunks"
        }) into your Knowledge Base.`
      );
    }

    if (errors.length > 0) {
      setErrorMessage(errors.join(" "));
    }
  };

  const handleRequestDelete = (doc: KnowledgeDocument) => {
    if (deletingDocId) return;
    setPendingDeleteDoc(doc);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteDoc || deletingDocId) return;

    const target = pendingDeleteDoc;
    setDeletingDocId(target.id);
    setSuccessMessage(null);
    setErrorMessage(null);

    try {
      const response = await fetch(
        `/api/knowledge/${encodeURIComponent(target.id)}`,
        {
          method: "DELETE",
        }
      );

      let data: DeleteApiResponse | null = null;
      try {
        data = (await response.json()) as DeleteApiResponse;
      } catch {
        data = null;
      }

      if (!response.ok) {
        setErrorMessage(
          data?.error || `Unable to delete "${target.title}". Please try again.`
        );
        return;
      }

      const removedChunks =
        typeof data?.removedChunks === "number"
          ? data.removedChunks
          : target.chunks;

      setDocuments((prev) => prev.filter((doc) => doc.id !== target.id));
      setSuccessMessage(
        `Deleted "${target.title}" and removed ${removedChunks} indexed ${
          removedChunks === 1 ? "chunk" : "chunks"
        }.`
      );
    } catch {
      setErrorMessage(
        `Network error while deleting "${target.title}". Please try again.`
      );
    } finally {
      setDeletingDocId(null);
      setPendingDeleteDoc(null);
    }
  };

  const filteredDocs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return documents;
    return documents.filter(
      (doc) =>
        doc.title.toLowerCase().includes(query) ||
        doc.fileName.toLowerCase().includes(query) ||
        doc.category.toLowerCase().includes(query)
    );
  }, [documents, searchQuery]);

  const totalChunks = documents.reduce((sum, doc) => sum + doc.chunks, 0);
  const indexedCount = documents.filter((d) => d.status === "Indexed").length;

  return (
    <div className="space-y-6">
      {/* Summary Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Total Documents</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums">
              {documents.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              Ready &amp; Indexed
            </p>
            <p className="text-xl font-bold text-slate-900 tabular-nums">
              {indexedCount} / {documents.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">
              Knowledge Chunks
            </p>
            <p className="text-xl font-bold text-slate-900 tabular-nums">
              {totalChunks}
            </p>
          </div>
        </div>
      </div>

      {/* Load Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleRetryLoad()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Deleting State */}
      {deletingDocId && pendingDeleteDoc && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-600" />
          <span>
            Deleting <strong className="font-semibold">{pendingDeleteDoc.title}</strong>
            ...
          </span>
        </div>
      )}

      {/* Uploading State */}
      {isUploading && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-800"
        >
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
          <span>
            Uploading and indexing{" "}
            <strong className="font-semibold">
              {uploadingFileName ?? "document"}
            </strong>
            ...
          </span>
        </div>
      )}

      {/* Success Banner */}
      {successMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Dismiss success message"
            className="rounded-md p-1 text-emerald-600 hover:bg-emerald-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Upload Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error message"
            className="rounded-md p-1 text-rose-600 hover:bg-rose-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Upload UI */}
      <UploadDropzone
        onFilesSelected={(files, category) =>
          void handleFilesSelected(files, category)
        }
        isUploading={isUploading}
      />

      {/* Document List */}
      <DocumentTable
        documents={filteredDocs}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onDeleteDocument={handleRequestDelete}
        isLoading={isLoadingDocs}
        deletingId={deletingDocId}
      />

      {/* Delete Confirmation Dialog */}
      {pendingDeleteDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={() => {
              if (!deletingDocId) setPendingDeleteDoc(null);
            }}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-doc-title"
            className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
          >
            <div className="space-y-1.5">
              <h3
                id="delete-doc-title"
                className="text-base font-semibold text-slate-900"
              >
                Delete Knowledge Document?
              </h3>
              <p className="text-xs leading-relaxed text-slate-600">
                Are you sure you want to delete{" "}
                <strong className="font-semibold text-slate-900">
                  {pendingDeleteDoc.title}
                </strong>{" "}
                ({pendingDeleteDoc.fileName})? This will remove the document and
                its {pendingDeleteDoc.chunks}{" "}
                {pendingDeleteDoc.chunks === 1 ? "chunk" : "chunks"} from
                semantic search.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={Boolean(deletingDocId)}
                onClick={() => setPendingDeleteDoc(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingDocId)}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingDocId ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Document</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

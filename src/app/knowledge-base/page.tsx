"use client";

import { useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Layers } from "lucide-react";
import { DocumentTable } from "@/components/knowledge-base/DocumentTable";
import { UploadDropzone } from "@/components/knowledge-base/UploadDropzone";
import { INITIAL_KNOWLEDGE_DOCS } from "@/data/mockData";
import type {
  DocumentCategory,
  DocumentFileType,
  KnowledgeDocument,
} from "@/types/support";

function inferFileType(fileName: string): DocumentFileType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".md")) return "Markdown";
  if (lower.endsWith(".docx")) return "DOCX";
  return "TXT";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function toDisplayTitle(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export default function KnowledgeBasePage() {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>(
    INITIAL_KNOWLEDGE_DOCS
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const scheduleIndexedTransition = (docIds: string[]) => {
    setTimeout(() => {
      setDocuments((prev) =>
        prev.map((doc) =>
          docIds.includes(doc.id)
            ? { ...doc, status: "Indexed", updatedAt: "Just now" }
            : doc
        )
      );
    }, 1200);
  };

  const handleFilesSelected = (files: File[], category: DocumentCategory) => {
    const newDocs: KnowledgeDocument[] = files.map((file, idx) => ({
      id: `doc-${Date.now()}-${idx}`,
      title: toDisplayTitle(file.name),
      fileName: file.name,
      fileType: inferFileType(file.name),
      category,
      size: formatBytes(file.size),
      chunks: Math.max(8, Math.round(file.size / 4096) || 16),
      status: "Processing",
      updatedAt: "Just now",
      summary:
        "Uploaded in UI preview. In production, this file will be chunked and embedded into your vector store.",
    }));

    setDocuments((prev) => [...newDocs, ...prev]);
    setUploadNotice(
      `Added ${newDocs.length} ${newDocs.length === 1 ? "document" : "documents"} to the indexing queue.`
    );
    scheduleIndexedTransition(newDocs.map((d) => d.id));
  };

  const handleSimulateSampleUpload = (category: DocumentCategory) => {
    const sampleId = `doc-${Date.now()}`;
    const sampleDoc: KnowledgeDocument = {
      id: sampleId,
      title: `${category} Troubleshooting FAQ`,
      fileName: `${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-faq.md`,
      fileType: "Markdown",
      category,
      size: "92 KB",
      chunks: 24,
      status: "Processing",
      updatedAt: "Just now",
      summary:
        "Simulated sample document added via UI preview to demonstrate chunking and status updates.",
    };

    setDocuments((prev) => [sampleDoc, ...prev]);
    setUploadNotice(`Simulated upload started for "${sampleDoc.title}".`);
    scheduleIndexedTransition([sampleId]);
  };

  const handleDeleteDocument = (id: string) => {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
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
            <p className="text-xs font-medium text-slate-500">Ready &amp; Indexed</p>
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

      {uploadNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-medium text-indigo-800">
          <span>{uploadNotice}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="font-semibold text-indigo-600 hover:text-indigo-800"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Upload UI */}
      <UploadDropzone
        onFilesSelected={handleFilesSelected}
        onSimulateSampleUpload={handleSimulateSampleUpload}
      />

      {/* Document List */}
      <DocumentTable
        documents={filteredDocs}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onDeleteDocument={handleDeleteDocument}
      />
    </div>
  );
}

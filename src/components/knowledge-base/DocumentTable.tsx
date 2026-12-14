"use client";

import { FileText, Search, Trash2 } from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { KnowledgeDocument } from "@/types/support";

interface DocumentTableProps {
  documents: KnowledgeDocument[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onDeleteDocument: (id: string) => void;
}

/**
 * Displays indexed and processing documents in the Knowledge Base.
 */
export function DocumentTable({
  documents,
  searchQuery,
  onSearchChange,
  onDeleteDocument,
}: DocumentTableProps) {
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Indexed Knowledge Sources ({documents.length})
          </h2>
          <p className="text-xs text-slate-500">
            Documents are split into semantic chunks for fast AI retrieval
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter documents..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {documents.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            No matching documents found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search filter or upload a new document above.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <FileText className="h-5 w-5" />
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {doc.title}
                    </h3>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {doc.fileType}
                    </span>
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                      {doc.category}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500">{doc.summary}</p>
                  <p className="text-[11px] text-slate-400">
                    {doc.fileName} · {doc.size} · {doc.chunks} chunks · Updated{" "}
                    {doc.updatedAt}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0 pl-13 sm:pl-0">
                <StatusBadge status={doc.status} />

                <button
                  type="button"
                  onClick={() => onDeleteDocument(doc.id)}
                  aria-label={`Remove ${doc.title}`}
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

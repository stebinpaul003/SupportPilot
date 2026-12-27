"use client";

import { useRef, useState } from "react";
import { CloudUpload, Loader2 } from "lucide-react";
import type { DocumentCategory } from "@/types/support";

const CATEGORIES: DocumentCategory[] = [
  "Billing",
  "Onboarding",
  "API & SDK",
  "Security",
  "Troubleshooting",
];

interface UploadDropzoneProps {
  onFilesSelected: (files: File[], category: DocumentCategory) => void;
  isUploading?: boolean;
}

/**
 * Interactive drag-and-drop and file-picker UI for uploading .pdf, .md, and .txt
 * documents to POST /api/knowledge/upload.
 */
export function UploadDropzone({
  onFilesSelected,
  isUploading = false,
}: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedCategory, setSelectedCategory] =
    useState<DocumentCategory>("Billing");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isUploading) return;

    const droppedFiles = Array.from(event.dataTransfer.files);
    if (droppedFiles.length > 0) {
      onFilesSelected(droppedFiles, selectedCategory);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFiles = event.target.files
      ? Array.from(event.target.files)
      : [];
    if (pickedFiles.length > 0 && !isUploading) {
      onFilesSelected(pickedFiles, selectedCategory);
    }
    event.target.value = "";
  };

  const triggerFilePicker = () => {
    if (!isUploading) {
      fileInputRef.current?.click();
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Upload Knowledge Documents
          </h2>
          <p className="text-xs text-slate-500">
            Upload product docs, FAQs, or runbooks to index them for Knowledge
            Base AI.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="doc-category"
            className="text-xs font-medium text-slate-600"
          >
            Category:
          </label>
          <select
            id="doc-category"
            value={selectedCategory}
            disabled={isUploading}
            onChange={(e) =>
              setSelectedCategory(e.target.value as DocumentCategory)
            }
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:opacity-60"
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Drag & Drop Area */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isUploading) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={triggerFilePicker}
        role="button"
        tabIndex={isUploading ? -1 : 0}
        aria-disabled={isUploading}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            triggerFilePicker();
          }
        }}
        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all ${
          isUploading
            ? "cursor-not-allowed border-indigo-300 bg-indigo-50/40 opacity-80"
            : isDragging
            ? "cursor-pointer border-indigo-500 bg-indigo-50/70"
            : "cursor-pointer border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/30"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.md,.txt"
          disabled={isUploading}
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 mb-3">
          {isUploading ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <CloudUpload className="h-6 w-6" />
          )}
        </div>

        <p className="text-sm font-semibold text-slate-900">
          {isUploading ? (
            "Uploading and indexing document..."
          ) : (
            <>
              Drag &amp; drop files here, or{" "}
              <span className="text-indigo-600 underline underline-offset-2">
                browse computer
              </span>
            </>
          )}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supports PDF (up to 5 MB) and Markdown (.md) / TXT (.txt) up to 512 KB
        </p>
      </div>
    </section>
  );
}

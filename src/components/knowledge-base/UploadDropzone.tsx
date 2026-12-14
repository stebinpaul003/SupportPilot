"use client";

import { useRef, useState } from "react";
import { CloudUpload, FilePlus2, Sparkles } from "lucide-react";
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
  onSimulateSampleUpload: (category: DocumentCategory) => void;
}

/**
 * Interactive drag-and-drop and file-picker UI for uploading support docs.
 * Pure frontend UI — files stay in browser memory for this prototype.
 */
export function UploadDropzone({
  onFilesSelected,
  onSimulateSampleUpload,
}: UploadDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [selectedCategory, setSelectedCategory] =
    useState<DocumentCategory>("Onboarding");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(event.dataTransfer.files);
    if (droppedFiles.length > 0) {
      onFilesSelected(droppedFiles, selectedCategory);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFiles = event.target.files
      ? Array.from(event.target.files)
      : [];
    if (pickedFiles.length > 0) {
      onFilesSelected(pickedFiles, selectedCategory);
    }
    event.target.value = "";
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Upload Knowledge Documents
          </h2>
          <p className="text-xs text-slate-500">
            Add product docs, FAQs, or runbooks for the AI Copilot to reference.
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
            onChange={(e) =>
              setSelectedCategory(e.target.value as DocumentCategory)
            }
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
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
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/70"
            : "border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/30"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.md,.txt,.docx"
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 mb-3">
          <CloudUpload className="h-6 w-6" />
        </div>

        <p className="text-sm font-semibold text-slate-900">
          Drag &amp; drop files here, or{" "}
          <span className="text-indigo-600 underline underline-offset-2">
            browse computer
          </span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supports PDF, Markdown (.md), DOCX, and TXT up to 25 MB each (UI
          preview)
        </p>
      </div>

      {/* Quick Demo Action */}
      <div className="flex flex-col gap-2 rounded-xl bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Sparkles className="h-4 w-4 text-indigo-500 shrink-0" />
          <span>
            Want to test the upload pipeline without selecting a local file?
          </span>
        </div>
        <button
          type="button"
          onClick={() => onSimulateSampleUpload(selectedCategory)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:bg-slate-100 shrink-0"
        >
          <FilePlus2 className="h-3.5 w-3.5 text-indigo-600" />
          <span>Simulate Sample Doc Upload</span>
        </button>
      </div>
    </section>
  );
}

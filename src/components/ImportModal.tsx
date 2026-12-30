"use client";

import { useState, useRef } from "react";
import type { DocumentDetail } from "@/lib/types";
import { FileUp, X, AlertCircle, CheckCircle2 } from "lucide-react";

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  targetDocumentId?: string;
  targetDocumentTitle?: string;
  onImported: (document: DocumentDetail) => void;
}

const ACCEPTED_TYPES = ".txt,.md,.docx";

export function ImportModal({
  open,
  onClose,
  targetDocumentId,
  targetDocumentTitle,
  onImported,
}: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const isExistingDraft = Boolean(targetDocumentId);

  function validateClientFile(candidate: File): string | null {
    const lower = candidate.name.toLowerCase();
    const validExt =
      lower.endsWith(".txt") ||
      lower.endsWith(".md") ||
      lower.endsWith(".docx");
    if (!validExt) {
      return `Unsupported file "${candidate.name}". Only .txt, .md, and .docx files are supported.`;
    }
    if (candidate.size === 0) {
      return "Selected file is empty.";
    }
    if (candidate.size > 2 * 1024 * 1024) {
      return "File exceeds the 2 MB maximum size limit.";
    }
    return null;
  }

  function handleSelectFile(candidate: File | null) {
    setError(null);
    if (!candidate) return;
    const validationErr = validateClientFile(candidate);
    if (validationErr) {
      setFile(null);
      setError(validationErr);
      return;
    }
    setFile(candidate);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Please choose a .txt, .md, or .docx file first.");
      return;
    }
    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (targetDocumentId) {
        formData.append("documentId", targetDocumentId);
        formData.append("mode", mode);
      }

      const res = await fetch("/api/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Import failed");
      }

      setFile(null);
      onImported(data.document as DocumentDetail);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import file");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2
              id="import-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              {isExistingDraft
                ? "Import File into Current Document"
                : "Import File as New Document"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isExistingDraft
                ? `Target: ${targetDocumentTitle}`
                : "Turn an existing file into an editable rich-text document."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close import modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const dropped = e.dataTransfer.files?.[0] ?? null;
              handleSelectFile(dropped);
            }}
            onClick={() => inputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
              dragging
                ? "border-indigo-500 bg-indigo-50/70"
                : "border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-slate-50"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED_TYPES}
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
            />
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
              <FileUp className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-800">
              Drop a file here, or{" "}
              <span className="text-indigo-600 underline">browse</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Supported formats: <strong className="font-semibold">.txt</strong>,{" "}
              <strong className="font-semibold">.md</strong>,{" "}
              <strong className="font-semibold">.docx</strong> · Max size:{" "}
              <strong className="font-semibold">2 MB</strong>
            </p>
          </div>

          {file && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900">
              <div className="flex items-center gap-2 truncate">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="truncate font-medium">{file.name}</span>
              </div>
              <span className="ml-2 shrink-0 text-xs text-emerald-700">
                {(file.size / 1024).toFixed(1)} KB
              </span>
            </div>
          )}

          {isExistingDraft && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-700">
                Import Behavior
              </p>
              <div className="mt-2 flex gap-4 text-xs text-slate-700">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={mode === "append"}
                    onChange={() => setMode("append")}
                    className="text-indigo-600"
                  />
                  Append below existing content
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="radio"
                    name="import-mode"
                    checked={mode === "replace"}
                    onChange={() => setMode("replace")}
                    className="text-indigo-600"
                  />
                  Replace draft content
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!file || uploading}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading
                ? "Importing..."
                : isExistingDraft
                  ? "Import Content"
                  : "Create Document"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

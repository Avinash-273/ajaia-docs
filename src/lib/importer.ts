import path from "node:path";
import mammoth from "mammoth";
import { marked } from "marked";
import { ValidationError } from "./errors";
import { sanitizeRichTextHtml } from "./sanitize";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const SUPPORTED_EXTENSIONS = [".txt", ".md", ".docx"] as const;
export type SupportedExtension = (typeof SUPPORTED_EXTENSIONS)[number];

export interface ImportedDocumentContent {
  title: string;
  contentHtml: string;
  extension: SupportedExtension;
  warnings: string[];
}

export function normalizeTitleFromFilename(fileName: string): string {
  const base = path.basename(fileName, path.extname(fileName));
  const cleaned = base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Imported Document";
  return cleaned.slice(0, 120);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "<p></p>";
  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((para) => {
      const lines = para.split("\n").map(escapeHtml).join("<br />");
      return `<p>${lines}</p>`;
    })
    .join("");
}

export async function parseUploadedFile(input: {
  fileName: string;
  buffer: Buffer;
}): Promise<ImportedDocumentContent> {
  const ext = path.extname(input.fileName).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(ext as SupportedExtension)) {
    throw new ValidationError(
      `Unsupported file type "${ext || "unknown"}". Supported formats: .txt, .md, .docx`
    );
  }

  if (input.buffer.byteLength === 0) {
    throw new ValidationError("The uploaded file is empty.");
  }

  if (input.buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new ValidationError(
      "File exceeds the 2 MB size limit. Please upload a smaller document."
    );
  }

  const extension = ext as SupportedExtension;
  const title = normalizeTitleFromFilename(input.fileName);

  if (extension === ".txt") {
    if (input.buffer.includes(0)) {
      throw new ValidationError(
        "This .txt file appears to contain binary data and could not be imported."
      );
    }
    const text = input.buffer.toString("utf8");
    const contentHtml = sanitizeRichTextHtml(plainTextToHtml(text));
    return { title, contentHtml, extension, warnings: [] };
  }

  if (extension === ".md") {
    if (input.buffer.includes(0)) {
      throw new ValidationError(
        "This .md file appears to contain binary data and could not be imported."
      );
    }
    const markdown = input.buffer.toString("utf8");
    const rendered = marked.parse(markdown, {
      async: false,
      gfm: true,
      breaks: true,
    }) as string;
    const contentHtml = sanitizeRichTextHtml(rendered);
    return { title, contentHtml, extension, warnings: [] };
  }

  // .docx
  try {
    const result = await mammoth.convertToHtml({ buffer: input.buffer });
    const contentHtml = sanitizeRichTextHtml(result.value);
    const warnings = result.messages
      .filter((m) => m.type === "warning")
      .map((m) => m.message)
      .slice(0, 5);
    return { title, contentHtml, extension, warnings };
  } catch {
    throw new ValidationError(
      "Could not parse .docx file. Please verify it is a valid Word (.docx) document."
    );
  }
}

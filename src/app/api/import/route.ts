import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { MAX_UPLOAD_BYTES, parseUploadedFile } from "@/lib/importer";
import { getStore } from "@/lib/store";

export async function POST(request: NextRequest) {
  try {
    const user = await requireSessionUser(request);
    const formData = await request.formData();
    const fileEntry = formData.get("file");
    const targetDocId = formData.get("documentId");
    const mode = formData.get("mode"); // "create" | "append" | "replace"

    if (!(fileEntry instanceof File)) {
      throw new ValidationError(
        "Please attach a file (.txt, .md, or .docx) to upload."
      );
    }

    if (fileEntry.size > MAX_UPLOAD_BYTES) {
      throw new ValidationError(
        "File exceeds the 2 MB size limit. Please upload a smaller document."
      );
    }

    const arrayBuffer = await fileEntry.arrayBuffer();
    const parsed = await parseUploadedFile({
      fileName: fileEntry.name || "uploaded.txt",
      buffer: Buffer.from(arrayBuffer),
    });

    const store = await getStore();

    if (typeof targetDocId === "string" && targetDocId.trim().length > 0) {
      const existing = await store.getDocumentForUser(
        targetDocId.trim(),
        user.id
      );
      if (existing.permission === "viewer") {
        throw new ForbiddenError(
          "You have Viewer (read-only) access and cannot import into this document."
        );
      }

      const safeImportLabel = `${parsed.title}${parsed.extension}`
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      const nextHtml =
        mode === "replace"
          ? parsed.contentHtml
          : `${existing.contentHtml}<hr /><p><em>Imported from ${safeImportLabel}</em></p>${parsed.contentHtml}`;

      const updated = await store.updateDocument({
        documentId: existing.id,
        actorId: user.id,
        contentHtml: nextHtml,
      });

      return NextResponse.json({
        document: updated,
        importedTitle: parsed.title,
        warnings: parsed.warnings,
      });
    }

    const created = await store.createDocument({
      ownerId: user.id,
      title: parsed.title,
      contentHtml: parsed.contentHtml,
      sourceFileName: fileEntry.name,
    });

    return NextResponse.json(
      {
        document: created,
        importedTitle: parsed.title,
        warnings: parsed.warnings,
      },
      { status: 201 }
    );
  } catch (error) {
    return jsonError(error);
  }
}

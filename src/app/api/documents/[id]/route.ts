import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import { ValidationError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { getStore } from "@/lib/store";

const updateDocumentSchema = z.object({
  title: z.string().max(160, "Title cannot exceed 160 characters").optional(),
  contentHtml: z.string().max(500_000, "Document content is too large").optional(),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser(request);
    const { id } = await context.params;
    const store = await getStore();
    const document = await store.getDocumentForUser(id, user.id);
    return NextResponse.json({ document });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateDocumentSchema.parse(body);

    if (parsed.title === undefined && parsed.contentHtml === undefined) {
      throw new ValidationError(
        "Provide at least one field (title or contentHtml) to update."
      );
    }

    const store = await getStore();
    const document = await store.updateDocument({
      documentId: id,
      actorId: user.id,
      title: parsed.title,
      contentHtml: parsed.contentHtml,
    });

    return NextResponse.json({ document });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser(request);
    const { id } = await context.params;
    const store = await getStore();
    await store.deleteDocument({ documentId: id, actorId: user.id });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { getStore } from "@/lib/store";

const createDocumentSchema = z.object({
  title: z.string().max(160, "Title cannot exceed 160 characters").optional(),
  contentHtml: z.string().max(500_000, "Document content is too large").optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requireSessionUser(request);
    const store = await getStore();
    const scope = request.nextUrl.searchParams.get("scope") ?? "all";
    const query = (request.nextUrl.searchParams.get("q") ?? "")
      .trim()
      .toLowerCase();

    let documents = await store.listDocumentsForUser(user.id);

    if (scope === "owned") {
      documents = documents.filter((d) => d.permission === "owner");
    } else if (scope === "shared") {
      documents = documents.filter((d) => d.permission !== "owner");
    }

    if (query) {
      documents = documents.filter(
        (d) =>
          d.title.toLowerCase().includes(query) ||
          d.excerpt.toLowerCase().includes(query) ||
          d.owner.name.toLowerCase().includes(query)
      );
    }

    return NextResponse.json({ documents });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireSessionUser(request);
    const body = await request.json().catch(() => ({}));
    const parsed = createDocumentSchema.parse(body);

    const store = await getStore();
    const document = await store.createDocument({
      ownerId: user.id,
      title: parsed.title ?? "Untitled Document",
      contentHtml: parsed.contentHtml ?? "<p></p>",
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

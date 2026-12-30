import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { getStore } from "@/lib/store";

const shareSchema = z.object({
  email: z.string().email("Please enter a valid collaborator email address"),
  role: z.enum(["editor", "viewer"]),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireSessionUser(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = shareSchema.parse(body);

    const store = await getStore();
    const document = await store.upsertShare({
      documentId: id,
      actorId: user.id,
      targetEmail: parsed.email,
      role: parsed.role,
    });

    return NextResponse.json({ document });
  } catch (error) {
    return jsonError(error);
  }
}

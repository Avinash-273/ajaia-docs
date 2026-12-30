import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { getStore } from "@/lib/store";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; userId: string }> }
) {
  try {
    const user = await requireSessionUser(request);
    const { id, userId } = await context.params;
    const store = await getStore();
    const document = await store.revokeShare({
      documentId: id,
      actorId: user.id,
      targetUserId: userId,
    });
    return NextResponse.json({ document });
  } catch (error) {
    return jsonError(error);
  }
}

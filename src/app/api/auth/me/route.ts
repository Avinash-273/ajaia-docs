import { NextRequest, NextResponse } from "next/server";
import { getOptionalSessionUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { getStore } from "@/lib/store";

export async function GET(request: NextRequest) {
  try {
    const store = await getStore();
    const [user, users] = await Promise.all([
      getOptionalSessionUser(request),
      store.listUsers(),
    ]);
    return NextResponse.json({
      user,
      users,
      backend: store.backendName,
    });
  } catch (error) {
    return jsonError(error);
  }
}

import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getStore } from "@/lib/store";

export async function GET() {
  try {
    const store = await getStore();
    const users = await store.listUsers();
    return NextResponse.json({
      ok: true,
      backend: store.backendName,
      usersCount: users.length,
    });
  } catch (error) {
    return jsonError(error);
  }
}

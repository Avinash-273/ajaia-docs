import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  signSessionToken,
} from "@/lib/auth";
import { NotFoundError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { getStore } from "@/lib/store";

const switchSchema = z.union([
  z.object({
    userId: z.string().min(1, "userId is required"),
  }),
  z.object({
    email: z.string().email("Please enter a valid email address"),
    name: z.string().min(1, "Name is required").max(80).optional(),
    roleTitle: z.string().max(60).optional(),
  }),
]);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = switchSchema.parse(body);
    const store = await getStore();

    let user = null;
    if ("userId" in parsed) {
      user = await store.getUserById(parsed.userId);
      if (!user) {
        throw new NotFoundError("Selected user account does not exist.");
      }
    } else {
      const existing = await store.getUserByEmail(parsed.email);
      if (existing) {
        user = existing;
      } else {
        const derivedName =
          parsed.name?.trim() ||
          parsed.email.split("@")[0].replace(/[._-]+/g, " ");
        user = await store.createUser({
          name: derivedName,
          email: parsed.email,
          roleTitle: parsed.roleTitle,
        });
      }
    }

    const token = signSessionToken(user.id);
    const users = await store.listUsers();
    const response = NextResponse.json({ user, users });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      getSessionCookieOptions(request)
    );
    return response;
  } catch (error) {
    return jsonError(error);
  }
}

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import {
  GET as listDocsGet,
  POST as createDocPost,
} from "@/app/api/documents/route";
import {
  GET as docGet,
  PATCH as docPatch,
} from "@/app/api/documents/[id]/route";
import { POST as sharePost } from "@/app/api/documents/[id]/shares/route";
import { POST as importPost } from "@/app/api/import/route";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { resetStoreCacheForTests } from "@/lib/store";

let tempDir: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ajaia-api-test-"));
  process.env.LOCAL_DATA_FILE = path.join(tempDir, "api-db.json");
  delete process.env.DATABASE_URL;
  resetStoreCacheForTests();
});

afterEach(async () => {
  delete process.env.LOCAL_DATA_FILE;
  resetStoreCacheForTests();
  await fs.rm(tempDir, { recursive: true, force: true });
});

function authedRequest(
  url: string,
  userId: string | null,
  init?: RequestInit
): NextRequest {
  const headers = new Headers(init?.headers);
  if (userId) {
    headers.set("cookie", `${SESSION_COOKIE_NAME}=${signSessionToken(userId)}`);
  }
  return new NextRequest(url, {
    ...init,
    headers,
  } as ConstructorParameters<typeof NextRequest>[1]);
}

describe("HTTP API Route Handlers", () => {
  it("reports health status and blocks unauthenticated document requests with 401", async () => {
    const healthRes = await healthGet();
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.backend).toBe("local-json");

    const unauthRes = await listDocsGet(
      authedRequest("http://localhost/api/documents", null)
    );
    expect(unauthRes.status).toBe(401);
  });

  it("enforces full HTTP create -> share -> viewer 403 -> editor 200 workflow", async () => {
    // Maya creates a doc
    const createRes = await createDocPost(
      authedRequest("http://localhost/api/documents", "usr_maya", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "HTTP API Spec",
          contentHtml: "<h1>API</h1><p>Initial</p>",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const { document } = await createRes.json();

    // Maya shares with Sam as viewer and Alex as editor
    const shareSam = await sharePost(
      authedRequest(
        `http://localhost/api/documents/${document.id}/shares`,
        "usr_maya",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "sam@ajaia.dev", role: "viewer" }),
        }
      ),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(shareSam.status).toBe(200);

    const shareAlex = await sharePost(
      authedRequest(
        `http://localhost/api/documents/${document.id}/shares`,
        "usr_maya",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "alex@ajaia.dev", role: "editor" }),
        }
      ),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(shareAlex.status).toBe(200);

    // Sam (Viewer) can GET, but PATCH returns 403
    const samGet = await docGet(
      authedRequest(`http://localhost/api/documents/${document.id}`, "usr_sam"),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(samGet.status).toBe(200);

    const samPatch = await docPatch(
      authedRequest(
        `http://localhost/api/documents/${document.id}`,
        "usr_sam",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Tampered" }),
        }
      ),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(samPatch.status).toBe(403);

    // Alex (Editor) can PATCH
    const alexPatch = await docPatch(
      authedRequest(
        `http://localhost/api/documents/${document.id}`,
        "usr_alex",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "HTTP API Spec v2",
            contentHtml: "<h1>API</h1><p>Edited by Alex</p>",
          }),
        }
      ),
      { params: Promise.resolve({ id: document.id }) }
    );
    expect(alexPatch.status).toBe(200);
    const updated = await alexPatch.json();
    expect(updated.document.title).toBe("HTTP API Spec v2");
    expect(updated.document.lastEditedBy.id).toBe("usr_alex");
  });

  it("handles multipart .md file import and rejects unsupported .pdf uploads with 400", async () => {
    const validForm = new FormData();
    validForm.append(
      "file",
      new File(["# Release Checklist\n\n- Verified build"], "release.md", {
        type: "text/markdown",
      })
    );

    const okRes = await importPost(
      authedRequest("http://localhost/api/import", "usr_maya", {
        method: "POST",
        body: validForm,
      })
    );
    expect(okRes.status).toBe(201);
    const okJson = await okRes.json();
    expect(okJson.document.title).toBe("release");
    expect(okJson.document.contentHtml).toContain("<h1>Release Checklist</h1>");

    const badForm = new FormData();
    badForm.append(
      "file",
      new File(["%PDF-1.5"], "unsupported.pdf", { type: "application/pdf" })
    );

    const badRes = await importPost(
      authedRequest("http://localhost/api/import", "usr_maya", {
        method: "POST",
        body: badForm,
      })
    );
    expect(badRes.status).toBe(400);
    const badJson = await badRes.json();
    expect(badJson.error).toContain("Unsupported file type");
  });
});

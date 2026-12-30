import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { signSessionToken, verifySessionToken } from "@/lib/auth";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import { MAX_UPLOAD_BYTES, parseUploadedFile } from "@/lib/importer";
import { htmlToMarkdown, sanitizeRichTextHtml } from "@/lib/sanitize";
import { getStore, resetStoreCacheForTests } from "@/lib/store";

let tempDir: string;
let tempDbPath: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ajaia-docs-test-"));
  tempDbPath = path.join(tempDir, "test-db.json");
  process.env.LOCAL_DATA_FILE = tempDbPath;
  delete process.env.DATABASE_URL;
  resetStoreCacheForTests();
});

afterEach(async () => {
  delete process.env.LOCAL_DATA_FILE;
  resetStoreCacheForTests();
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe("Persistence & Document Lifecycle", () => {
  it("persists document creation, rich-text edits, and rename across store reloads", async () => {
    const store = await getStore();
    const created = await store.createDocument({
      ownerId: "usr_maya",
      title: "Product Launch Brief",
      contentHtml:
        "<h1>Launch Plan</h1><p>With <strong>bold</strong>, <em>italic</em>, and <u>underline</u>.</p><ul><li>Ship MVP</li></ul>",
    });

    await store.updateDocument({
      documentId: created.id,
      actorId: "usr_maya",
      title: "Launch Brief v2",
      contentHtml:
        "<h2>Updated Scope</h2><ol><li>First milestone</li><li>Second milestone</li></ol>",
    });

    // Simulate server restart / page reload with fresh store cache
    resetStoreCacheForTests();
    const reloadedStore = await getStore();
    const fetched = await reloadedStore.getDocumentForUser(
      created.id,
      "usr_maya"
    );

    expect(fetched.title).toBe("Launch Brief v2");
    expect(fetched.permission).toBe("owner");
    expect(fetched.contentHtml).toContain("<h2>Updated Scope</h2>");
    expect(fetched.contentHtml).toContain("<ol>");
  });
});

describe("Sharing & Role-Based Access Control", () => {
  it("enforces owner, editor, viewer, and unshared boundaries", async () => {
    const store = await getStore();
    const doc = await store.createDocument({
      ownerId: "usr_maya",
      title: "Shared Spec",
      contentHtml: "<p>Initial draft</p>",
    });

    // Grant editor to Alex, viewer to Sam
    await store.upsertShare({
      documentId: doc.id,
      actorId: "usr_maya",
      targetEmail: "alex@ajaia.dev",
      role: "editor",
    });
    const afterShares = await store.upsertShare({
      documentId: doc.id,
      actorId: "usr_maya",
      targetEmail: "sam@ajaia.dev",
      role: "viewer",
    });

    expect(afterShares.collaborators).toHaveLength(2);

    // Editor can edit and rename, and lastEditedBy updates
    const editedByAlex = await store.updateDocument({
      documentId: doc.id,
      actorId: "usr_alex",
      title: "Shared Spec (Reviewed)",
      contentHtml: "<p>Updated by Alex</p>",
    });
    expect(editedByAlex.lastEditedBy.id).toBe("usr_alex");
    expect(editedByAlex.permission).toBe("editor");

    // Editor cannot manage shares or delete
    await expect(
      store.upsertShare({
        documentId: doc.id,
        actorId: "usr_alex",
        targetEmail: "sam@ajaia.dev",
        role: "editor",
      })
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      store.deleteDocument({ documentId: doc.id, actorId: "usr_alex" })
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Viewer can read, cannot edit
    const samView = await store.getDocumentForUser(doc.id, "usr_sam");
    expect(samView.permission).toBe("viewer");

    await expect(
      store.updateDocument({
        documentId: doc.id,
        actorId: "usr_sam",
        contentHtml: "<p>Unauthorized edit</p>",
      })
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Unshared new user cannot read
    const jordan = await store.createUser({
      name: "Jordan Lee",
      email: "jordan@ajaia.dev",
    });
    await expect(
      store.getDocumentForUser(doc.id, jordan.id)
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Owner revokes Sam's access -> Sam immediately loses read access
    await store.revokeShare({
      documentId: doc.id,
      actorId: "usr_maya",
      targetUserId: "usr_sam",
    });
    await expect(
      store.getDocumentForUser(doc.id, "usr_sam")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("File Import, Sanitization & Auth Tokens", () => {
  it("converts .md and .txt files into sanitized rich HTML and rejects invalid uploads", async () => {
    const md = await parseUploadedFile({
      fileName: "weekly_notes-v1.md",
      buffer: Buffer.from(
        "# Weekly Sync\n\n- **Shipped** auth\n- *Testing* upload\n\n<script>alert('xss')</script>"
      ),
    });
    expect(md.title).toBe("weekly notes v1");
    expect(md.contentHtml).toContain("<h1>Weekly Sync</h1>");
    expect(md.contentHtml).toContain("<strong>Shipped</strong>");
    expect(md.contentHtml).not.toContain("<script>");

    const txt = await parseUploadedFile({
      fileName: "meeting-notes.txt",
      buffer: Buffer.from("Line one\nLine two\n\nParagraph <two>"),
    });
    expect(txt.title).toBe("meeting notes");
    expect(txt.contentHtml).toContain("<p>Line one<br />Line two</p>");
    expect(txt.contentHtml).toContain("&lt;two&gt;");

    await expect(
      parseUploadedFile({
        fileName: "evil.pdf",
        buffer: Buffer.from("%PDF-1.4"),
      })
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      parseUploadedFile({
        fileName: "empty.txt",
        buffer: Buffer.alloc(0),
      })
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      parseUploadedFile({
        fileName: "huge.txt",
        buffer: Buffer.alloc(MAX_UPLOAD_BYTES + 1, 65),
      })
    ).rejects.toBeInstanceOf(ValidationError);

    await expect(
      parseUploadedFile({
        fileName: "corrupt.docx",
        buffer: Buffer.from("not-a-zip-docx"),
      })
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("strips dangerous attributes and script blocks while preserving rich text and exports markdown", () => {
    const sanitized = sanitizeRichTextHtml(
      '<h2 onclick="alert(1)">Title</h2><script>steal()</script><p><u>Important</u> item</p><img src=x onerror=alert(1)><svg onload="alert(2)">x</svg>'
    );
    expect(sanitized).toBe("<h2>Title</h2><p><u>Important</u> item</p>");
    expect(htmlToMarkdown(sanitized)).toContain("## Title");
  });

  it("signs and verifies session cookies and rejects tampered tokens", () => {
    const token = signSessionToken("usr_maya");
    expect(verifySessionToken(token)).toBe("usr_maya");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
    expect(verifySessionToken("")).toBeNull();
  });
});

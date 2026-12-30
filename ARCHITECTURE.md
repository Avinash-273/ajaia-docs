# Architecture & Product Prioritization Note

## 1. Product Goal & Prioritization Philosophy

Rather than shipping a broad, shallow clone of Google Docs, **Ajaia Docs** focuses deeply on the four behaviors that make an internal collaborative workspace actually usable:

1. **Coherent rich-text editing:** Predictable headings (`H1`–`H3`), bold, italic, underline, bulleted/numbered lists, blockquotes, undo/redo, inline renaming, and debounced auto-save + explicit `Save` (`Ctrl/Cmd+S`).
2. **Product-relevant file import:** Turn `.txt`, `.md`, or `.docx` files directly into editable rich-text documents—or append/replace inside an active draft—with explicit format/size bounds and XSS sanitization.
3. **Clear ownership & role-based sharing:** Visible separation between *Owned by me* and *Shared with me*, one-click demo account switching for instant reviewer testing, and server-enforced `Owner`, `Editor`, and `Viewer` permissions.
4. **Zero-friction persistence locally and in production:** Works out-of-the-box with zero external setup for local reviewers (`npm install && npm run dev`), while persisting durably in **Neon PostgreSQL** when deployed to serverless Vercel.

---

## 2. Key Technical Decisions & Tradeoffs

### A. Rich-Text Editor: TipTap (ProseMirror) over `contentEditable`
- **Choice:** `@tiptap/react` + `StarterKit` + `Underline` + `Placeholder`.
- **Why:** Raw `document.execCommand` is deprecated and behaves inconsistently across browsers on lists, nested headings, and undo stacks. TipTap gives Google-Docs-grade keyboard shortcuts (`Ctrl+B/I/U`, markdown shortcuts like `#` and `-`), clean HTML/JSON state, and deterministic read-only locking (`editor.setEditable(false)`) for `Viewer` collaborators.
- **Tradeoff:** Adds ~140 KB client bundle size compared to a raw `<textarea>` or `contentEditable`, which is well worth the elimination of browser formatting bugs.

### B. Persistence: Dual Storage Adapter (`LocalJsonStore` + `PostgresStore`)
- **Choice:** A unified `AppStore` interface in [`src/lib/store.ts`](src/lib/store.ts) that selects:
  - **`PostgresStore` (`@neondatabase/serverless`)** whenever `DATABASE_URL` is configured (production Vercel deployment).
  - **`LocalJsonStore`** (serialized write queue + atomic `writeFile` / `rename` to `data/ajaia-docs.json`) when `DATABASE_URL` is omitted (zero-config local review and Vitest isolation).
- **Why not SQLite (`better-sqlite3`)?**
  1. Native C++ addons frequently fail to compile on Windows developer machines without Visual Studio Build Tools.
  2. Serverless platforms (like Vercel) have ephemeral filesystems where local SQLite files are wiped between cold starts.
- **Why lazy initialization?** `getStore()` instantiates `neon(DATABASE_URL)` lazily at request time rather than module load time so `next build` succeeds safely before environment variables exist, and `ensureInitialized()` runs idempotent DDL + `ON CONFLICT DO NOTHING` seeding.

### C. File Ingestion & Security (`mammoth`, `marked`, `htmlparser2`)
- **Choice:** Server-side parsing in [`src/lib/importer.ts`](src/lib/importer.ts) with strict validation (`<= 2 MB`, `.txt` / `.md` / `.docx` only, binary null-byte checks) followed by an allowlist HTML sanitizer built on `htmlparser2` ([`src/lib/sanitize.ts`](src/lib/sanitize.ts)).
- **Why:** Uploaded `.md` and `.docx` files can contain raw HTML or unexpected formatting tags. Running every imported *and* saved document through a streaming `htmlparser2` allowlist parser guarantees zero stored XSS while preserving headings, emphasis, underline, and lists—without CJS/ESM `require(ESM)` conflicts in serverless Node runtimes.

### D. Authentication & Access Control
- **Choice:** HMAC-SHA256 signed HTTP-only cookie (`ajaia_session`) paired with pre-seeded demo accounts (`Maya Chen`, `Alex Rivera`, `Sam Patel`) and a one-click account switcher + custom user signup.
- **Why:** Reviewers can verify `Owner` vs `Editor` vs `Viewer` flows in seconds without creating passwords or hitting an external auth paywall, while every API endpoint still authenticates via a tamper-resistant server cookie and enforces RBAC server-side (`403 Forbidden` on Viewer edits or non-owner share mutations).

---

## 3. System Flow

```text
Browser (Next.js App Router + TipTap)
  │
  ├── Cookie: ajaia_session (HMAC-SHA256 signed)
  │
  ├── /api/auth/*      ──► Signed session cookie + user directory
  ├── /api/documents/* ──► Zod validation + RBAC (Owner / Editor / Viewer) + htmlparser2 allowlist
  ├── /api/import      ──► .txt / .md (marked) / .docx (mammoth) ──► htmlparser2 allowlist
  │
  ▼
AppStore Interface (src/lib/store.ts)
  ├── DATABASE_URL set   ──► Neon PostgreSQL (users, documents, document_shares)
  └── Local / Test mode  ──► Atomic JSON store (data/ajaia-docs.json)
```

---

## 4. Intentionally Deprioritized (Scope Cuts)

To stay focused on reliability and polish within the 240-minute constraint, the following were intentionally deferred:
- **Character-by-character CRDT real-time sync (Yjs / WebSockets):** Replaced with clean turn-based persistence (`lastEditedBy` audit metadata + auto-save + live permission verification).
- **Comments, suggestion mode, and nested folder trees:** Kept navigation flat (`All`, `Owned by me`, `Shared with me`, search) so document discovery stays immediate.
- **Password / OAuth login:** Replaced with signed cookie sessions + seeded demo accounts so reviewers can test sharing without credential friction.

---

## 5. What I Would Build Next (With Another 2–4 Hours)

1. **Polling / SSE live collaboration banner & optimistic concurrency check** (`version` column check on `PATCH` so concurrent editors never silently overwrite each other).
2. **Lightweight Version History** (auto-snapshots on manual save / major diffs with one-click restore).
3. **Inline Comments & Mentions** anchored to ProseMirror marks.
4. **End-to-end Playwright browser tests** run in CI against a preview deployment.

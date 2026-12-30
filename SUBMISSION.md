# Submission Overview — Ajaia Docs

## Live Links & Credentials

- **Live Deployment URL:** https://ajaia-docs-eight-sage.vercel.app
- **GitHub Repository:** https://github.com/Avinash-273/ajaia-docs
- **Walkthrough Video URL:** See [`WALKTHROUGH_VIDEO_URL.txt`](WALKTHROUGH_VIDEO_URL.txt)
- **Production Persistence:** Neon PostgreSQL (`DATABASE_URL` connected on Vercel)
- **Local Zero-Config Persistence:** Serialized atomic JSON store (`data/ajaia-docs.json`)

### Seeded Test Accounts (One-Click Switcher in Top-Right Header)
No passwords or external sign-up required:

- **Maya Chen** (`maya@ajaia.dev`) — Product Lead *(default session on initial visit)*
- **Alex Rivera** (`alex@ajaia.dev`) — Full-Stack Engineer
- **Sam Patel** (`sam@ajaia.dev`) — AI Systems Engineer

You can also create new accounts via the switcher (`New user account`) and share documents with them immediately.

---

## Included Files in This Folder

| Deliverable | Path | Purpose |
| --- | --- | --- |
| **Source Code** | [`src/`](src/), [`tests/`](tests/), [`package.json`](package.json) | Full-stack Next.js (TypeScript) + TipTap + Neon Postgres / local JSON app |
| **Setup & Run Guide** | [`README.md`](README.md) | Local run commands, supported file types (`.txt`, `.md`, `.docx`), demo accounts, API behavior |
| **Architecture Note** | [`ARCHITECTURE.md`](ARCHITECTURE.md) | Technical tradeoffs, system flow, intentional scope cuts, next 2–4 hour roadmap |
| **AI Workflow Note** | [`AI_WORKFLOW.md`](AI_WORKFLOW.md) | AI tools used, where AI accelerated work, specific AI outputs rejected/fixed, verification steps |
| **Submission Manifest** | [`SUBMISSION.md`](SUBMISSION.md) | This checklist of deliverables, links, credentials, and scope status |
| **Walkthrough Video Link** | [`WALKTHROUGH_VIDEO_URL.txt`](WALKTHROUGH_VIDEO_URL.txt) | Unlisted Loom/YouTube walkthrough URL (`WALKTHROUGH_SCRIPT.md` includes recording outline) |
| **Sample Import Fixtures** | [`sample-imports/`](sample-imports/) | Ready-to-test `.md` and `.txt` files for upload demos |
| **Screenshots** | [`screenshots/`](screenshots/) | UI verification captures from the live deployment |

---

## Feature Completeness & Scope Summary

### What Is Working End-to-End
1. **Document Creation & Rich-Text Editing:** Create documents, rename inline, format with TipTap (`H1`/`H2`/`H3`, Normal text, **Bold**, *Italic*, <u>Underline</u>, Bulleted lists, Numbered lists, Blockquotes, Undo/Redo), auto-save + manual `Save` (`Ctrl/Cmd+S`), and export to Markdown (`.md`).
2. **File Upload (`.txt`, `.md`, `.docx`):** Drag-and-drop or browse upload up to `2 MB` to create a new editable document or import into an active draft, with strict extension/size/binary validation and `htmlparser2` allowlist sanitization.
3. **Role-Based Sharing (`Owner` / `Editor` / `Viewer`):** Clear *All*, *Owned by me*, and *Shared with me* filters; Share dialog to add collaborators, update roles (`Editor` vs `Viewer`), or revoke access; server-enforced `403` locks for `Viewer` mutations and non-owner share changes.
4. **Persistence & Deployment:** Live Vercel production build backed by Neon Postgres, plus zero-config local JSON persistence for local review.
5. **Automated Tests:** 8 passing Vitest tests across [`tests/store-and-import.test.ts`](tests/store-and-import.test.ts) and [`tests/api-routes.test.ts`](tests/api-routes.test.ts) (`npm test`) alongside strict TypeScript (`npm run typecheck`) and production Next.js build (`npm run build`).

### What Is Incomplete / Intentionally Deferred
- Real-time character-level multi-cursor CRDT sync (WebSockets/Yjs)
- Inline commenting, suggestion mode, and document version history snapshots
- Full OAuth/password user management (replaced by signed HTTP-only cookies + demo switcher for frictionless review)

### What I Would Build Next (With Another 2–4 Hours)
1. **Optimistic concurrency locking (`version` check on `PATCH`) + lightweight polling banner** to prevent silent overwrites when two editors modify the same doc concurrently.
2. **Document Version History** capturing snapshots on explicit saves with diff view & one-click restore.
3. **Inline Text Comments** anchored to ProseMirror marks with resolve/reply threads.
4. **Automated Playwright E2E suite** running in GitHub Actions against Vercel preview deployments.

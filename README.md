# Ajaia Docs

A lightweight collaborative document editor inspired by Google Docs, built for speed, clarity, and reliable full-stack execution under a 240-minute scope.

## Live Deployment

- **Live App URL:** https://ajaia-docs-eight-sage.vercel.app
- **Source Repository:** https://github.com/Avinash-273/ajaia-docs
- **Walkthrough Video:** _(see [`WALKTHROUGH_VIDEO_URL.txt`](WALKTHROUGH_VIDEO_URL.txt))_

---

## Demo Accounts (No Passwords Required)

Ajaia Docs ships with three pre-seeded team accounts and a **one-click account switcher** in the top-right header so reviewers can immediately test ownership, editing, and read-only sharing flows:

| Name | Email | Role Title | Pre-seeded Access |
| --- | --- | --- | --- |
| **Maya Chen** *(default)* | `maya@ajaia.dev` | Product Lead | Owns *Q1 AI-Native Product Roadmap*; Editor on *Engineering Architecture*; Viewer on *Team Onboarding* |
| **Alex Rivera** | `alex@ajaia.dev` | Full-Stack Engineer | Owns *Engineering Architecture*; Editor on *Q1 AI-Native Product Roadmap* |
| **Sam Patel** | `sam@ajaia.dev` | AI Systems Engineer | Owns *Team Onboarding*; Viewer on *Q1 AI-Native Product Roadmap* |

You can also create and sign in as any new teammate directly from the switcher or sign-in screen and immediately share documents with their email.

---

## Implemented Capabilities

### 1. Document Creation & Rich-Text Editing
- Create new documents, rename documents inline (from the workspace list or editor header), save manually (`Save` button or `Ctrl/Cmd+S`), and auto-save on a 900ms debounce.
- Rich-text formatting powered by **TipTap (ProseMirror)**:
  - Headings (`H1`, `H2`, `H3`) and Normal body text
  - **Bold**, *Italic*, <u>Underline</u>
  - Bulleted lists, Numbered lists, Blockquotes
  - Undo / Redo history & live word count
  - Clean Markdown export (`Export .md`)

### 2. File Upload & Import
- Upload files from the workspace (`Import File` -> creates a new editable document) or from inside the editor (`Import` -> appends below or replaces current draft).
- **Supported file types:** `.txt`, `.md`, and `.docx`
- **Maximum file size:** `2 MB`
- **Validation & Security:** Client and server validation enforce file extension, non-empty content, binary/null-byte rejection for text/markdown files, and strict HTML allowlist sanitization (`htmlparser2`) to prevent stored XSS.
- Sample files for quick testing are provided in [`sample-imports/`](sample-imports/).

### 3. Role-Based Sharing (`Owner` / `Editor` / `Viewer`)
- Workspace tabs separate **All**, **Owned by me**, and **Shared with me**, with permission badges (`Owner`, `Shared · Editor`, `Shared · Viewer`) and owner metadata.
- Document owners can grant access by teammate email, switch collaborator roles between `Editor` and `Viewer`, or revoke access in real time.
- **Server-enforced access control:**
  - `Owner`: Full edit, rename, share management, and delete.
  - `Editor`: Can read, edit content, import into draft, and rename; blocked (`403`) from managing shares or deleting.
  - `Viewer`: Read-only access with disabled toolbar + banner; blocked (`403`) on all mutation endpoints.

### 4. Persistence
- **Zero-config local mode (default):** Automatically stores users, documents, and shares in `data/ajaia-docs.json` using serialized atomic temp-file writes (`writeFile` + `rename`). Survives browser refreshes and server restarts with zero external setup.
- **Production Postgres mode:** When `DATABASE_URL` is configured (e.g., Neon Postgres on Vercel), automatically initializes schema tables and seeds starter data idempotently.

---

## Local Setup & Commands

### Prerequisites
- **Node.js 20+** (tested on Node `22.23.5`)
- **npm 10+**

### Run Locally
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000). No `.env` file or external database is required for local review.

### Optional Environment Variables (`.env.example`)
- `DATABASE_URL`: PostgreSQL connection string for Neon/Postgres persistence.
- `AUTH_SECRET`: HMAC-SHA256 secret for signing HTTP-only session cookies.

### Verification Commands
```bash
npm run typecheck   # TypeScript strict check
npm test            # Vitest store, RBAC, upload validation, and HTTP API route tests
npm run build       # Production Next.js build
npm start           # Serve production build locally
```

---

## Project Status & Scope Transparency

### What Is Working End-to-End
- Creating, renaming, formatting, auto-saving, manually saving, deleting, and exporting documents
- Importing `.txt`, `.md`, and `.docx` files into new or existing documents with strict validation and XSS sanitization
- Role-based sharing (`Owner`, `Editor`, `Viewer`) with live account switching and server-side RBAC enforcement
- Dual persistence (`LocalJsonStore` for zero-config local runs, `PostgresStore` for serverless production)
- Automated Vitest suite across persistence, permissions, upload parsing, cookies, and API route handlers

### Intentionally Incomplete / Deferred
- **Real-time multi-cursor CRDT sync (WebSockets/Yjs):** Documents use turn-based persistence rather than character-by-character live cursors.
- **Inline comments, version history, and folder hierarchies:** Scoped out to prioritize core reliability and clean UX.
- **Password / OAuth authentication:** Replaced with signed cookie sessions and instant demo accounts for fast reviewer verification.

### What I Would Build Next (With Another 2–4 Hours)
1. **Optimistic concurrency control (`version` check on `PATCH`) + live update polling** so simultaneous editors receive a merge/refresh prompt instead of overwriting each other.
2. **Document Version History** with snapshots on manual save and one-click restore.
3. **Inline commenting** anchored to text selections.
4. **Playwright E2E tests** in CI against Vercel preview deployments.

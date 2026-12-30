# 3–5 Minute Walkthrough Video Script & Checklist

Use this quick outline when recording your Loom or unlisted YouTube walkthrough (target: ~3.5–4.5 minutes):

## 1. Opening & Product Framing (0:00 – 0:30)
- Introduce **Ajaia Docs**: a lightweight collaborative document editor built within the 240-minute scope.
- State the prioritization goal upfront: *deep reliability on editing, file import, role-based sharing, and dual persistence rather than shallow breadth.*

## 2. Core User Flow Live Demo (0:30 – 2:30)
1. **Workspace Overview (`/`):**
   - Point out the active account pill (**Maya Chen**) and clear separation of **All**, **Owned by me**, and **Shared with me** documents.
2. **Create, Format & Persist:**
   - Click **New Document**, rename the title inline, type a heading (`H1`/`H2`), **bold**, *italic*, <u>underline</u>, and a bulleted/numbered list.
   - Show the live `Saving...` → `Saved` indicator (and `Ctrl+S` / Save button), then **refresh the browser** to prove persistence.
3. **File Upload (`.txt`, `.md`, `.docx`):**
   - Click **Import File**, point out explicit supported formats + 2 MB limit in the UI, upload a `.md` or `.docx` file, and show it open immediately as an editable rich-text document.
   - Mention strict validation (unsupported types like `.pdf` or oversized files are rejected cleanly, and HTML is sanitized server-side).
4. **Role-Based Sharing (`Owner` / `Editor` / `Viewer`):**
   - Open **Share**, grant **Alex Rivera** `Editor` access and **Sam Patel** `Viewer` access (or open the pre-shared doc).
   - Use the top-right **Account Switcher** to switch to **Alex Rivera** → edit the shared doc (`Last edited by Alex Rivera` updates).
   - Switch to **Sam Patel** → show the amber **Viewer (Read-only)** banner, locked toolbar, and explain that edits are also blocked with `403` on the backend API.

## 3. Intentional Scope Cuts & Architecture Decisions (2:30 – 3:30)
- **What was intentionally deprioritized:** No CRDT character-level live cursors, comments, or nested folders—prioritized clean turn-based persistence and airtight access boundaries.
- **Key decisions:**
  - **TipTap (ProseMirror)** over raw `contentEditable` for reliable lists/headings/undo.
  - **Dual `AppStore` (`LocalJsonStore` + Neon `PostgresStore`)**: zero-config local execution for reviewers + durable Postgres on Vercel without native Windows SQLite compile issues.

## 4. AI-Native Workflow & Verification (3:30 – 4:15)
- Explain how you used AI intentionally to accelerate scaffolding, test generation, and Edge/API wiring.
- Highlight 2 concrete things you **corrected/rejected** from typical AI output:
  1. Lazy-initializing Neon Postgres (`getStore()`) + idempotent `ON CONFLICT` seeding so `next build` doesn't crash without `DATABASE_URL`.
  2. Server-side `sanitize-html` + binary checks on imports + clearing pending auto-save timers on account switching.
- Show passing `npm test` (Vitest) + `npm run build` in terminal, and wrap up with what you'd build next in 2–4 hours (version history, optimistic concurrency locking, inline comments).

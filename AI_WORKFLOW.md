# AI-Native Workflow Note

This project was built using **Antigravity (Gemini)** as an active engineering partner inside a 240-minute timebox. Below is a transparent breakdown of how AI accelerated delivery, where AI outputs were modified or rejected, and how quality was verified.

---

## 1. AI Tools Used

- **Antigravity Agentic IDE (Gemini):** Used for problem decomposition, time-boxed planning, full-stack TypeScript scaffolding, TipTap integration, unit/integration test authoring, and documentation drafting.

---

## 2. Where AI Materially Sped Up Work

1. **Rapid full-stack vertical slice:** Generated aligned TypeScript domain types (`src/lib/types.ts`), Zod-validated Next.js App Router API routes, and TipTap React components in parallel without boilerplate lag.
2. **Symmetric import/export utilities:** Accelerated `.txt`, `.md` (`marked`), and `.docx` (`mammoth`) ingestion plus lightweight HTML-to-Markdown export (`htmlToMarkdown`) and strict allowlist sanitization.
3. **Automated test coverage:** Quickly scaffolded isolated temporary-file persistence tests covering CRUD reload survival, RBAC boundary rejections (`Owner` / `Editor` / `Viewer` / unshared user), upload validation, and HMAC cookie tampering.

---

## 3. What AI-Generated / Default Patterns Were Changed or Rejected

Rather than accepting default boilerplate blindly, several patterns were intentionally rejected or hardened:

1. **Rejected native SQLite (`better-sqlite3`) and top-level DB initialization:**
   - *Initial/common AI pattern:* Scaffolding `better-sqlite3` for local persistence or instantiating `neon(process.env.DATABASE_URL!)` at module top level.
   - *Why changed:* Native C++ bindings frequently break `npm install` on Windows machines without Visual Studio build tools, and local files do not persist on Vercel serverless deployments. Additionally, top-level DB client creation crashes `next build` when env vars aren't injected at build time.
   - *Final design:* Pure-JS dual `AppStore` (`LocalJsonStore` with serialized atomic temp-rename writes locally + lazy-initialized `PostgresStore` with `ON CONFLICT DO NOTHING` idempotent seeding in production).

2. **Rejected `document.execCommand` and `sanitize-html` CJS/ESM wrapper:**
   - *Why changed:* `execCommand` is deprecated and inconsistent on lists/headings across browsers. Additionally, `sanitize-html` passed locally on Node 22 but threw `ERR_REQUIRE_ESM` (`require()` of ESM `htmlparser2`) when externalized in Vercel's serverless runtime (`vercel logs` caught this immediately on `/api/health`).
   - *Final design:* TipTap (`immediatelyRender: false` for Next.js SSR compatibility) paired with a zero-bloat ESM allowlist HTML sanitizer built directly on `htmlparser2`'s streaming parser, plus null-byte rejection for masquerading binary `.txt`/`.md` uploads.

3. **Hardened auto-save, account switching, and local production cookies:**
   - *Why changed:* In a workspace with a live account switcher, a pending 900ms debounced save timer from User A could fire right after switching to User B. Additionally, local `next start` smoke testing caught that setting `secure: process.env.NODE_ENV === "production"` on session cookies breaks `http://localhost` production previews over HTTP.
   - *Final design:* Cleared pending auto-save timers on account switch and unmount, escaped imported filename metadata before HTML append, enforced `Viewer` read-only locks in backend API handlers rather than relying solely on UI disabled states, and derived cookie `secure` flags from `x-forwarded-proto` / `request.nextUrl.protocol` instead of `NODE_ENV`.

4. **Adjusted responsive editor controls:**
   - *Why changed:* Initial draft hid `Save` and `Import` buttons below desktop breakpoints (`hidden sm:inline-flex` / `hidden lg:inline-flex`).
   - *Final design:* Made icon actions reachable across smaller viewports while hiding only text labels on narrow screens.

---

## 4. How Correctness, UX Quality, and Reliability Were Verified

1. **Static type checking:** `npm run typecheck` (`tsc --noEmit`) across all server routes, store adapters, and React client components.
2. **Automated unit & boundary tests:** `npm test` (Vitest) validating persistence across store restarts, RBAC permissions (`Owner`, `Editor`, `Viewer`, revoked user, unshared user), file import validation/sanitization, and signed session verification.
3. **Production build verification:** `npm run build` (`next build`) confirming zero SSR hydration or missing-env build-time failures.
4. **End-to-end functional walkthrough:** Verified workspace creation, inline rename, rich-text formatting, `.txt`/`.md`/`.docx` upload, sharing modal grant/role-change/revoke, and multi-user persistence across browser refreshes on the running app.

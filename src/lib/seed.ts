import type { DatabaseSnapshot } from "./types";

export const DEFAULT_DEMO_USER_ID = "usr_maya";

export function createSeedData(): DatabaseSnapshot {
  const now = Date.now();
  const isoAgo = (minutesAgo: number) =>
    new Date(now - minutesAgo * 60_000).toISOString();

  return {
    users: [
      {
        id: "usr_maya",
        name: "Maya Chen",
        email: "maya@ajaia.dev",
        roleTitle: "Product Lead",
        avatarColor: "#2563eb",
        createdAt: isoAgo(240),
      },
      {
        id: "usr_alex",
        name: "Alex Rivera",
        email: "alex@ajaia.dev",
        roleTitle: "Full-Stack Engineer",
        avatarColor: "#059669",
        createdAt: isoAgo(235),
      },
      {
        id: "usr_sam",
        name: "Sam Patel",
        email: "sam@ajaia.dev",
        roleTitle: "AI Systems Engineer",
        avatarColor: "#7c3aed",
        createdAt: isoAgo(230),
      },
    ],
    documents: [
      {
        id: "doc_roadmap",
        title: "Q1 AI-Native Product Roadmap",
        ownerId: "usr_maya",
        lastEditedById: "usr_maya",
        sourceFileName: null,
        createdAt: isoAgo(180),
        updatedAt: isoAgo(95),
        contentHtml: `<h1>Q1 AI-Native Product Roadmap</h1><p>This shared workspace spec tracks how <strong>Ajaia</strong> ships high-leverage internal tools with tight execution loops.</p><h2>Core Priorities</h2><ul><li><strong>Zero-friction collaboration:</strong> Instant sharing with clear <em>Owner</em>, <em>Editor</em>, and <em>Viewer</em> permissions.</li><li><strong>Structured formatting:</strong> Clean headings, <u>emphasis</u>, and nested lists without noisy chrome.</li><li><strong>File ingestion:</strong> Import <code>.txt</code>, <code>.md</code>, or <code>.docx</code> directly into editable drafts.</li></ul><h2>Milestone Sequence</h2><ol><li>Ship cohesive document editor and role-based sharing.</li><li>Validate persistence and access boundaries with automated tests.</li><li>Deploy live build on Vercel with Postgres persistence.</li></ol>`,
      },
      {
        id: "doc_arch",
        title: "Engineering Architecture & Tradeoffs",
        ownerId: "usr_alex",
        lastEditedById: "usr_alex",
        sourceFileName: "architecture-draft.md",
        createdAt: isoAgo(150),
        updatedAt: isoAgo(42),
        contentHtml: `<h1>Engineering Architecture Notes</h1><p>Designed for rapid iteration without sacrificing data integrity or authorization boundaries.</p><h2>Key Decisions</h2><ul><li><strong>TipTap over raw contentEditable:</strong> Eliminates browser formatting quirks and enables clean undo/redo.</li><li><strong>Dual persistence adapter:</strong> Local atomic JSON store for zero-config review; Neon Postgres for serverless production.</li><li><strong>Server-enforced RBAC:</strong> Viewer read-only locks are enforced on API routes, not just hidden in React.</li></ul>`,
      },
      {
        id: "doc_guide",
        title: "Team Onboarding: Importing & Sharing",
        ownerId: "usr_sam",
        lastEditedById: "usr_sam",
        sourceFileName: null,
        createdAt: isoAgo(120),
        updatedAt: isoAgo(15),
        contentHtml: `<h1>Team Onboarding Guide</h1><p>You currently have <strong>Viewer (read-only)</strong> access to this document as Maya Chen.</p><h2>What Viewers Can Do</h2><ul><li>Read formatted content and inspect document metadata.</li><li>Export content to Markdown for offline review.</li></ul><p><em>Try switching accounts in the top-right bar to Sam Patel to edit this doc or upgrade Maya to Editor!</em></p>`,
      },
    ],
    shares: [
      {
        id: "shr_1",
        documentId: "doc_roadmap",
        userId: "usr_alex",
        role: "editor",
        grantedById: "usr_maya",
        createdAt: isoAgo(90),
      },
      {
        id: "shr_2",
        documentId: "doc_roadmap",
        userId: "usr_sam",
        role: "viewer",
        grantedById: "usr_maya",
        createdAt: isoAgo(88),
      },
      {
        id: "shr_3",
        documentId: "doc_arch",
        userId: "usr_maya",
        role: "editor",
        grantedById: "usr_alex",
        createdAt: isoAgo(40),
      },
      {
        id: "shr_4",
        documentId: "doc_guide",
        userId: "usr_maya",
        role: "viewer",
        grantedById: "usr_sam",
        createdAt: isoAgo(14),
      },
    ],
  };
}

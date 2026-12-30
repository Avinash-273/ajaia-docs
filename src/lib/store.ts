import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { ForbiddenError, NotFoundError, ValidationError } from "./errors";
import { buildDocumentExcerpt, sanitizeRichTextHtml } from "./sanitize";
import { createSeedData } from "./seed";
import type {
  CollaboratorView,
  DatabaseSnapshot,
  DocumentDetail,
  DocumentPermission,
  DocumentRecord,
  DocumentShare,
  DocumentSummary,
  ShareRole,
  User,
} from "./types";

export interface AppStore {
  readonly backendName: "postgres" | "local-json";
  listUsers(): Promise<User[]>;
  getUserById(id: string): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  createUser(input: {
    name: string;
    email: string;
    roleTitle?: string;
  }): Promise<User>;
  listDocumentsForUser(userId: string): Promise<DocumentSummary[]>;
  getDocumentForUser(
    documentId: string,
    userId: string
  ): Promise<DocumentDetail>;
  createDocument(input: {
    ownerId: string;
    title: string;
    contentHtml: string;
    sourceFileName?: string | null;
  }): Promise<DocumentDetail>;
  updateDocument(input: {
    documentId: string;
    actorId: string;
    title?: string;
    contentHtml?: string;
  }): Promise<DocumentDetail>;
  deleteDocument(input: { documentId: string; actorId: string }): Promise<void>;
  upsertShare(input: {
    documentId: string;
    actorId: string;
    targetEmail: string;
    role: ShareRole;
  }): Promise<DocumentDetail>;
  revokeShare(input: {
    documentId: string;
    actorId: string;
    targetUserId: string;
  }): Promise<DocumentDetail>;
}

const AVATAR_COLORS = [
  "#2563eb",
  "#059669",
  "#7c3aed",
  "#db2777",
  "#d97706",
  "#0891b2",
];

function normalizeTitle(rawTitle: string | undefined): string {
  const trimmed = (rawTitle ?? "").trim();
  if (!trimmed) return "Untitled Document";
  if (trimmed.length > 160) {
    throw new ValidationError("Document title cannot exceed 160 characters.");
  }
  return trimmed;
}

function resolvePermission(
  doc: DocumentRecord,
  shares: DocumentShare[],
  userId: string
): DocumentPermission | null {
  if (doc.ownerId === userId) return "owner";
  const match = shares.find(
    (s) => s.documentId === doc.id && s.userId === userId
  );
  return match ? match.role : null;
}

function assertReadAccess(permission: DocumentPermission | null): DocumentPermission {
  if (!permission) {
    throw new ForbiddenError(
      "You do not have access to this document. Ask the owner to share it with you."
    );
  }
  return permission;
}

function assertEditAccess(permission: DocumentPermission | null): void {
  const resolved = assertReadAccess(permission);
  if (resolved === "viewer") {
    throw new ForbiddenError(
      "You have Viewer (read-only) access to this document."
    );
  }
}

function assertOwnerAccess(permission: DocumentPermission | null): void {
  const resolved = assertReadAccess(permission);
  if (resolved !== "owner") {
    throw new ForbiddenError(
      "Only the document owner can manage sharing settings or delete this document."
    );
  }
}

function buildDetailFromSnapshot(
  doc: DocumentRecord,
  permission: DocumentPermission,
  usersById: Map<string, User>,
  shares: DocumentShare[]
): DocumentDetail {
  const owner = usersById.get(doc.ownerId);
  const lastEditedBy = usersById.get(doc.lastEditedById) ?? owner;
  if (!owner || !lastEditedBy) {
    throw new Error(`Missing owner metadata for document ${doc.id}`);
  }

  const collaborators: CollaboratorView[] = shares
    .filter((s) => s.documentId === doc.id)
    .map((s) => {
      const user = usersById.get(s.userId);
      if (!user) return null;
      return {
        shareId: s.id,
        user,
        role: s.role,
        createdAt: s.createdAt,
      };
    })
    .filter((item): item is CollaboratorView => item !== null)
    .sort((a, b) => a.user.name.localeCompare(b.user.name));

  return {
    id: doc.id,
    title: doc.title,
    contentHtml: doc.contentHtml,
    ownerId: doc.ownerId,
    owner,
    lastEditedById: doc.lastEditedById,
    lastEditedBy,
    permission,
    collaborators,
    sourceFileName: doc.sourceFileName,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

class LocalJsonStore implements AppStore {
  readonly backendName = "local-json" as const;
  private writeQueue: Promise<unknown> = Promise.resolve();

  private getFilePath(): string {
    return (
      process.env.LOCAL_DATA_FILE ||
      path.join(process.cwd(), "data", "ajaia-docs.json")
    );
  }

  private async ensureSeeded(): Promise<DatabaseSnapshot> {
    const filePath = this.getFilePath();
    try {
      const raw = await fs.readFile(filePath, "utf8");
      return JSON.parse(raw) as DatabaseSnapshot;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT") throw error;
      const seed = createSeedData();
      await this.writeSnapshot(seed);
      return seed;
    }
  }

  private async writeSnapshot(snapshot: DatabaseSnapshot): Promise<void> {
    const filePath = this.getFilePath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${randomUUID()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
    await fs.rename(tmpPath, filePath);
  }

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(fn, fn);
    this.writeQueue = next.catch(() => undefined);
    return next;
  }

  async listUsers(): Promise<User[]> {
    const db = await this.ensureSeeded();
    return [...db.users].sort((a, b) => a.name.localeCompare(b.name));
  }

  async getUserById(id: string): Promise<User | null> {
    const db = await this.ensureSeeded();
    return db.users.find((u) => u.id === id) ?? null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    const db = await this.ensureSeeded();
    const normalized = email.trim().toLowerCase();
    return db.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  }

  async createUser(input: {
    name: string;
    email: string;
    roleTitle?: string;
  }): Promise<User> {
    return this.runSerialized(async () => {
      const db = await this.ensureSeeded();
      const normalizedEmail = input.email.trim().toLowerCase();
      const existing = db.users.find(
        (u) => u.email.toLowerCase() === normalizedEmail
      );
      if (existing) {
        return existing;
      }

      const cleanName = input.name.trim();
      if (!cleanName) {
        throw new ValidationError("Name is required to create an account.");
      }

      const user: User = {
        id: `usr_${randomUUID().slice(0, 8)}`,
        name: cleanName.slice(0, 80),
        email: normalizedEmail,
        roleTitle: (input.roleTitle ?? "Team Member").trim().slice(0, 60),
        avatarColor: AVATAR_COLORS[db.users.length % AVATAR_COLORS.length],
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      await this.writeSnapshot(db);
      return user;
    });
  }

  async listDocumentsForUser(userId: string): Promise<DocumentSummary[]> {
    const db = await this.ensureSeeded();
    const usersById = new Map(db.users.map((u) => [u.id, u]));

    return db.documents
      .map((doc) => {
        const permission = resolvePermission(doc, db.shares, userId);
        if (!permission) return null;
        const owner = usersById.get(doc.ownerId);
        const lastEditedBy = usersById.get(doc.lastEditedById) ?? owner;
        if (!owner || !lastEditedBy) return null;

        const sharesCount = db.shares.filter(
          (s) => s.documentId === doc.id
        ).length;

        return {
          id: doc.id,
          title: doc.title,
          excerpt: buildDocumentExcerpt(doc.contentHtml),
          ownerId: doc.ownerId,
          owner,
          lastEditedById: doc.lastEditedById,
          lastEditedBy,
          permission,
          sharesCount,
          sourceFileName: doc.sourceFileName,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        } satisfies DocumentSummary;
      })
      .filter((item): item is DocumentSummary => item !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getDocumentForUser(
    documentId: string,
    userId: string
  ): Promise<DocumentDetail> {
    const db = await this.ensureSeeded();
    const doc = db.documents.find((d) => d.id === documentId);
    if (!doc) {
      throw new NotFoundError("Document not found.");
    }
    const permission = assertReadAccess(
      resolvePermission(doc, db.shares, userId)
    );
    const usersById = new Map(db.users.map((u) => [u.id, u]));
    return buildDetailFromSnapshot(doc, permission, usersById, db.shares);
  }

  async createDocument(input: {
    ownerId: string;
    title: string;
    contentHtml: string;
    sourceFileName?: string | null;
  }): Promise<DocumentDetail> {
    return this.runSerialized(async () => {
      const db = await this.ensureSeeded();
      const owner = db.users.find((u) => u.id === input.ownerId);
      if (!owner) {
        throw new NotFoundError("Owner account not found.");
      }

      const now = new Date().toISOString();
      const doc: DocumentRecord = {
        id: `doc_${randomUUID().slice(0, 10)}`,
        title: normalizeTitle(input.title),
        contentHtml: sanitizeRichTextHtml(input.contentHtml),
        ownerId: owner.id,
        lastEditedById: owner.id,
        sourceFileName: input.sourceFileName ?? null,
        createdAt: now,
        updatedAt: now,
      };
      db.documents.push(doc);
      await this.writeSnapshot(db);

      const usersById = new Map(db.users.map((u) => [u.id, u]));
      return buildDetailFromSnapshot(doc, "owner", usersById, db.shares);
    });
  }

  async updateDocument(input: {
    documentId: string;
    actorId: string;
    title?: string;
    contentHtml?: string;
  }): Promise<DocumentDetail> {
    return this.runSerialized(async () => {
      const db = await this.ensureSeeded();
      const doc = db.documents.find((d) => d.id === input.documentId);
      if (!doc) {
        throw new NotFoundError("Document not found.");
      }

      const permission = resolvePermission(doc, db.shares, input.actorId);
      assertEditAccess(permission);

      if (input.title !== undefined) {
        doc.title = normalizeTitle(input.title);
      }
      if (input.contentHtml !== undefined) {
        doc.contentHtml = sanitizeRichTextHtml(input.contentHtml);
      }
      doc.lastEditedById = input.actorId;
      doc.updatedAt = new Date().toISOString();

      await this.writeSnapshot(db);
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      return buildDetailFromSnapshot(doc, permission!, usersById, db.shares);
    });
  }

  async deleteDocument(input: {
    documentId: string;
    actorId: string;
  }): Promise<void> {
    return this.runSerialized(async () => {
      const db = await this.ensureSeeded();
      const idx = db.documents.findIndex((d) => d.id === input.documentId);
      if (idx === -1) {
        throw new NotFoundError("Document not found.");
      }
      const doc = db.documents[idx];
      const permission = resolvePermission(doc, db.shares, input.actorId);
      assertOwnerAccess(permission);

      db.documents.splice(idx, 1);
      db.shares = db.shares.filter((s) => s.documentId !== doc.id);
      await this.writeSnapshot(db);
    });
  }

  async upsertShare(input: {
    documentId: string;
    actorId: string;
    targetEmail: string;
    role: ShareRole;
  }): Promise<DocumentDetail> {
    return this.runSerialized(async () => {
      const db = await this.ensureSeeded();
      const doc = db.documents.find((d) => d.id === input.documentId);
      if (!doc) {
        throw new NotFoundError("Document not found.");
      }
      const permission = resolvePermission(doc, db.shares, input.actorId);
      assertOwnerAccess(permission);

      const normalizedEmail = input.targetEmail.trim().toLowerCase();
      const targetUser = db.users.find(
        (u) => u.email.toLowerCase() === normalizedEmail
      );
      if (!targetUser) {
        throw new NotFoundError(
          `No workspace user found for "${input.targetEmail}". Choose a teammate or sign them up first.`
        );
      }
      if (targetUser.id === doc.ownerId) {
        throw new ValidationError(
          "The document owner already has full access."
        );
      }

      const existing = db.shares.find(
        (s) => s.documentId === doc.id && s.userId === targetUser.id
      );
      if (existing) {
        existing.role = input.role;
      } else {
        db.shares.push({
          id: `shr_${randomUUID().slice(0, 8)}`,
          documentId: doc.id,
          userId: targetUser.id,
          role: input.role,
          grantedById: input.actorId,
          createdAt: new Date().toISOString(),
        });
      }

      await this.writeSnapshot(db);
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      return buildDetailFromSnapshot(doc, "owner", usersById, db.shares);
    });
  }

  async revokeShare(input: {
    documentId: string;
    actorId: string;
    targetUserId: string;
  }): Promise<DocumentDetail> {
    return this.runSerialized(async () => {
      const db = await this.ensureSeeded();
      const doc = db.documents.find((d) => d.id === input.documentId);
      if (!doc) {
        throw new NotFoundError("Document not found.");
      }
      const permission = resolvePermission(doc, db.shares, input.actorId);
      assertOwnerAccess(permission);

      const beforeLen = db.shares.length;
      db.shares = db.shares.filter(
        (s) =>
          !(s.documentId === doc.id && s.userId === input.targetUserId)
      );
      if (db.shares.length === beforeLen) {
        throw new NotFoundError("Collaborator access entry not found.");
      }

      await this.writeSnapshot(db);
      const usersById = new Map(db.users.map((u) => [u.id, u]));
      return buildDetailFromSnapshot(doc, "owner", usersById, db.shares);
    });
  }
}

type NeonSql = ReturnType<typeof neon>;

class PostgresStore implements AppStore {
  readonly backendName = "postgres" as const;
  private sql: NeonSql;
  private initPromise: Promise<void> | null = null;

  constructor(databaseUrl: string) {
    this.sql = neon(databaseUrl);
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.runInit().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  private async runInit(): Promise<void> {
    await this.sql`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        role_title TEXT NOT NULL,
        avatar_color TEXT NOT NULL,
        created_at TEXT NOT NULL
      )
    `;

    await this.sql`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content_html TEXT NOT NULL,
        owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        last_edited_by_id TEXT NOT NULL REFERENCES users(id),
        source_file_name TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `;

    await this.sql`
      CREATE TABLE IF NOT EXISTS document_shares (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
        granted_by_id TEXT NOT NULL REFERENCES users(id),
        created_at TEXT NOT NULL,
        UNIQUE (document_id, user_id)
      )
    `;

    const existingUsers = (await this.sql`SELECT COUNT(*)::int AS count FROM users`) as Array<{
      count: number;
    }>;
    if ((existingUsers[0]?.count ?? 0) === 0) {
      const seed = createSeedData();
      for (const u of seed.users) {
        await this.sql`
          INSERT INTO users (id, name, email, role_title, avatar_color, created_at)
          VALUES (${u.id}, ${u.name}, ${u.email}, ${u.roleTitle}, ${u.avatarColor}, ${u.createdAt})
          ON CONFLICT (id) DO NOTHING
        `;
      }
      for (const d of seed.documents) {
        await this.sql`
          INSERT INTO documents (id, title, content_html, owner_id, last_edited_by_id, source_file_name, created_at, updated_at)
          VALUES (${d.id}, ${d.title}, ${d.contentHtml}, ${d.ownerId}, ${d.lastEditedById}, ${d.sourceFileName}, ${d.createdAt}, ${d.updatedAt})
          ON CONFLICT (id) DO NOTHING
        `;
      }
      for (const s of seed.shares) {
        await this.sql`
          INSERT INTO document_shares (id, document_id, user_id, role, granted_by_id, created_at)
          VALUES (${s.id}, ${s.documentId}, ${s.userId}, ${s.role}, ${s.grantedById}, ${s.createdAt})
          ON CONFLICT (document_id, user_id) DO NOTHING
        `;
      }
    }
  }

  private mapUser(row: Record<string, unknown>): User {
    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      roleTitle: String(row.role_title),
      avatarColor: String(row.avatar_color),
      createdAt: String(row.created_at),
    };
  }

  private mapDoc(row: Record<string, unknown>): DocumentRecord {
    return {
      id: String(row.id),
      title: String(row.title),
      contentHtml: String(row.content_html),
      ownerId: String(row.owner_id),
      lastEditedById: String(row.last_edited_by_id),
      sourceFileName:
        row.source_file_name === null || row.source_file_name === undefined
          ? null
          : String(row.source_file_name),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private mapShare(row: Record<string, unknown>): DocumentShare {
    return {
      id: String(row.id),
      documentId: String(row.document_id),
      userId: String(row.user_id),
      role: String(row.role) as ShareRole,
      grantedById: String(row.granted_by_id),
      createdAt: String(row.created_at),
    };
  }

  async listUsers(): Promise<User[]> {
    await this.ensureInitialized();
    const rows = (await this.sql`
      SELECT id, name, email, role_title, avatar_color, created_at
      FROM users
      ORDER BY name ASC
    `) as Record<string, unknown>[];
    return rows.map((r) => this.mapUser(r));
  }

  async getUserById(id: string): Promise<User | null> {
    await this.ensureInitialized();
    const rows = (await this.sql`
      SELECT id, name, email, role_title, avatar_color, created_at
      FROM users
      WHERE id = ${id}
      LIMIT 1
    `) as Record<string, unknown>[];
    return rows[0] ? this.mapUser(rows[0]) : null;
  }

  async getUserByEmail(email: string): Promise<User | null> {
    await this.ensureInitialized();
    const normalized = email.trim().toLowerCase();
    const rows = (await this.sql`
      SELECT id, name, email, role_title, avatar_color, created_at
      FROM users
      WHERE LOWER(email) = ${normalized}
      LIMIT 1
    `) as Record<string, unknown>[];
    return rows[0] ? this.mapUser(rows[0]) : null;
  }

  async createUser(input: {
    name: string;
    email: string;
    roleTitle?: string;
  }): Promise<User> {
    await this.ensureInitialized();
    const existing = await this.getUserByEmail(input.email);
    if (existing) return existing;

    const cleanName = input.name.trim();
    if (!cleanName) {
      throw new ValidationError("Name is required to create an account.");
    }

    const users = await this.listUsers();
    const user: User = {
      id: `usr_${randomUUID().slice(0, 8)}`,
      name: cleanName.slice(0, 80),
      email: input.email.trim().toLowerCase(),
      roleTitle: (input.roleTitle ?? "Team Member").trim().slice(0, 60),
      avatarColor: AVATAR_COLORS[users.length % AVATAR_COLORS.length],
      createdAt: new Date().toISOString(),
    };

    await this.sql`
      INSERT INTO users (id, name, email, role_title, avatar_color, created_at)
      VALUES (${user.id}, ${user.name}, ${user.email}, ${user.roleTitle}, ${user.avatarColor}, ${user.createdAt})
      ON CONFLICT (email) DO NOTHING
    `;
    const saved = await this.getUserByEmail(user.email);
    return saved ?? user;
  }

  async listDocumentsForUser(userId: string): Promise<DocumentSummary[]> {
    await this.ensureInitialized();
    const users = await this.listUsers();
    const usersById = new Map(users.map((u) => [u.id, u]));

    const docRows = (await this.sql`
      SELECT DISTINCT d.*
      FROM documents d
      LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = ${userId}
      WHERE d.owner_id = ${userId} OR s.user_id = ${userId}
      ORDER BY d.updated_at DESC
    `) as Record<string, unknown>[];

    const shareRows = (await this.sql`
      SELECT id, document_id, user_id, role, granted_by_id, created_at
      FROM document_shares
    `) as Record<string, unknown>[];
    const shares = shareRows.map((r) => this.mapShare(r));

    return docRows
      .map((row) => {
        const doc = this.mapDoc(row);
        const permission = resolvePermission(doc, shares, userId);
        if (!permission) return null;
        const owner = usersById.get(doc.ownerId);
        const lastEditedBy = usersById.get(doc.lastEditedById) ?? owner;
        if (!owner || !lastEditedBy) return null;

        return {
          id: doc.id,
          title: doc.title,
          excerpt: buildDocumentExcerpt(doc.contentHtml),
          ownerId: doc.ownerId,
          owner,
          lastEditedById: doc.lastEditedById,
          lastEditedBy,
          permission,
          sharesCount: shares.filter((s) => s.documentId === doc.id).length,
          sourceFileName: doc.sourceFileName,
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        } satisfies DocumentSummary;
      })
      .filter((item): item is DocumentSummary => item !== null);
  }

  async getDocumentForUser(
    documentId: string,
    userId: string
  ): Promise<DocumentDetail> {
    await this.ensureInitialized();
    const docRows = (await this.sql`
      SELECT * FROM documents WHERE id = ${documentId} LIMIT 1
    `) as Record<string, unknown>[];
    if (!docRows[0]) {
      throw new NotFoundError("Document not found.");
    }
    const doc = this.mapDoc(docRows[0]);
    const shareRows = (await this.sql`
      SELECT * FROM document_shares WHERE document_id = ${documentId}
    `) as Record<string, unknown>[];
    const shares = shareRows.map((r) => this.mapShare(r));

    const permission = assertReadAccess(resolvePermission(doc, shares, userId));
    const users = await this.listUsers();
    const usersById = new Map(users.map((u) => [u.id, u]));
    return buildDetailFromSnapshot(doc, permission, usersById, shares);
  }

  async createDocument(input: {
    ownerId: string;
    title: string;
    contentHtml: string;
    sourceFileName?: string | null;
  }): Promise<DocumentDetail> {
    await this.ensureInitialized();
    const owner = await this.getUserById(input.ownerId);
    if (!owner) {
      throw new NotFoundError("Owner account not found.");
    }
    const now = new Date().toISOString();
    const id = `doc_${randomUUID().slice(0, 10)}`;
    const title = normalizeTitle(input.title);
    const contentHtml = sanitizeRichTextHtml(input.contentHtml);
    const sourceFileName = input.sourceFileName ?? null;

    await this.sql`
      INSERT INTO documents (id, title, content_html, owner_id, last_edited_by_id, source_file_name, created_at, updated_at)
      VALUES (${id}, ${title}, ${contentHtml}, ${owner.id}, ${owner.id}, ${sourceFileName}, ${now}, ${now})
    `;

    return this.getDocumentForUser(id, owner.id);
  }

  async updateDocument(input: {
    documentId: string;
    actorId: string;
    title?: string;
    contentHtml?: string;
  }): Promise<DocumentDetail> {
    await this.ensureInitialized();
    const existing = await this.getDocumentForUser(
      input.documentId,
      input.actorId
    );
    assertEditAccess(existing.permission);

    const nextTitle =
      input.title !== undefined ? normalizeTitle(input.title) : existing.title;
    const nextContent =
      input.contentHtml !== undefined
        ? sanitizeRichTextHtml(input.contentHtml)
        : existing.contentHtml;
    const updatedAt = new Date().toISOString();

    await this.sql`
      UPDATE documents
      SET title = ${nextTitle},
          content_html = ${nextContent},
          last_edited_by_id = ${input.actorId},
          updated_at = ${updatedAt}
      WHERE id = ${input.documentId}
    `;

    return this.getDocumentForUser(input.documentId, input.actorId);
  }

  async deleteDocument(input: {
    documentId: string;
    actorId: string;
  }): Promise<void> {
    await this.ensureInitialized();
    const existing = await this.getDocumentForUser(
      input.documentId,
      input.actorId
    );
    assertOwnerAccess(existing.permission);

    await this.sql`
      DELETE FROM documents WHERE id = ${input.documentId}
    `;
  }

  async upsertShare(input: {
    documentId: string;
    actorId: string;
    targetEmail: string;
    role: ShareRole;
  }): Promise<DocumentDetail> {
    await this.ensureInitialized();
    const existing = await this.getDocumentForUser(
      input.documentId,
      input.actorId
    );
    assertOwnerAccess(existing.permission);

    const targetUser = await this.getUserByEmail(input.targetEmail);
    if (!targetUser) {
      throw new NotFoundError(
        `No workspace user found for "${input.targetEmail}". Choose a teammate or sign them up first.`
      );
    }
    if (targetUser.id === existing.ownerId) {
      throw new ValidationError("The document owner already has full access.");
    }

    const id = `shr_${randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    await this.sql`
      INSERT INTO document_shares (id, document_id, user_id, role, granted_by_id, created_at)
      VALUES (${id}, ${input.documentId}, ${targetUser.id}, ${input.role}, ${input.actorId}, ${now})
      ON CONFLICT (document_id, user_id)
      DO UPDATE SET role = EXCLUDED.role
    `;

    return this.getDocumentForUser(input.documentId, input.actorId);
  }

  async revokeShare(input: {
    documentId: string;
    actorId: string;
    targetUserId: string;
  }): Promise<DocumentDetail> {
    await this.ensureInitialized();
    const existing = await this.getDocumentForUser(
      input.documentId,
      input.actorId
    );
    assertOwnerAccess(existing.permission);

    const deleted = (await this.sql`
      DELETE FROM document_shares
      WHERE document_id = ${input.documentId} AND user_id = ${input.targetUserId}
      RETURNING id
    `) as Record<string, unknown>[];

    if (deleted.length === 0) {
      throw new NotFoundError("Collaborator access entry not found.");
    }

    return this.getDocumentForUser(input.documentId, input.actorId);
  }
}

let cachedLocalStore: LocalJsonStore | null = null;
let cachedPostgresStore: PostgresStore | null = null;

export async function getStore(): Promise<AppStore> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    if (!cachedPostgresStore) {
      cachedPostgresStore = new PostgresStore(databaseUrl);
    }
    return cachedPostgresStore;
  }

  if (!cachedLocalStore) {
    cachedLocalStore = new LocalJsonStore();
  }
  return cachedLocalStore;
}

export function resetStoreCacheForTests(): void {
  cachedLocalStore = null;
  cachedPostgresStore = null;
}

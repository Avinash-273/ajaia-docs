"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { DocumentDetail, DocumentSummary, User } from "@/lib/types";
import { DEFAULT_DEMO_USER_ID } from "@/lib/seed";
import { AuthGate } from "./AuthGate";
import { ImportModal } from "./ImportModal";
import { PermissionBadge } from "./PermissionBadge";
import { ShareModal } from "./ShareModal";
import { UserSwitcher } from "./UserSwitcher";
import {
  FileText,
  FileUp,
  Plus,
  Search,
  Share2,
  Trash2,
  Pencil,
  Users,
  Database,
  Check,
  X,
} from "lucide-react";

type ScopeTab = "all" | "owned" | "shared";

const SIGNED_OUT_KEY = "ajaia_signed_out";

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function WorkspaceView() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [backendName, setBackendName] = useState<string>("local-json");
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [scope, setScope] = useState<ScopeTab>("all");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [shareDoc, setShareDoc] = useState<DocumentDetail | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const fetchDocuments = useCallback(async () => {
    const res = await fetch("/api/documents");
    if (res.status === 401) {
      setDocuments([]);
      return;
    }
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to load documents");
    }
    setDocuments(data.documents as DocumentSummary[]);
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const meRes = await fetch("/api/auth/me");
      const meData = await meRes.json();
      setUsers(meData.users ?? []);
      setBackendName(meData.backend ?? "local-json");

      if (meData.user) {
        setCurrentUser(meData.user as User);
        await fetchDocuments();
        return;
      }

      const signedOut =
        typeof window !== "undefined" &&
        window.sessionStorage.getItem(SIGNED_OUT_KEY) === "1";

      if (!signedOut && (meData.users?.length ?? 0) > 0) {
        const defaultUserId =
          meData.users.find((u: User) => u.id === DEFAULT_DEMO_USER_ID)?.id ??
          meData.users[0].id;
        const switchRes = await fetch("/api/auth/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: defaultUserId }),
        });
        const switchData = await switchRes.json();
        if (switchRes.ok && switchData.user) {
          setCurrentUser(switchData.user as User);
          setUsers(switchData.users ?? meData.users);
          await fetchDocuments();
          return;
        }
      }

      setCurrentUser(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initialize workspace"
      );
    } finally {
      setLoading(false);
    }
  }, [fetchDocuments]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  async function handleSwitchUser(userId: string) {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SIGNED_OUT_KEY);
    }
    const res = await fetch("/api/auth/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not switch user");
    setCurrentUser(data.user as User);
    setUsers(data.users as User[]);
    await fetchDocuments();
  }

  async function handleCreateAndSwitch(input: { name: string; email: string }) {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(SIGNED_OUT_KEY);
    }
    const res = await fetch("/api/auth/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not create user");
    setCurrentUser(data.user as User);
    setUsers(data.users as User[]);
    await fetchDocuments();
  }

  async function handleLogout() {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(SIGNED_OUT_KEY, "1");
    }
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setDocuments([]);
  }

  async function handleCreateDocument() {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "Untitled Document",
          contentHtml: "<p></p>",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create document");
      router.push(`/docs/${data.document.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create document");
      setCreating(false);
    }
  }

  async function handleOpenShare(docId: string) {
    try {
      const res = await fetch(`/api/documents/${docId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load share dialog");
      setShareDoc(data.document as DocumentDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load shares");
    }
  }

  async function handleDelete(doc: DocumentSummary) {
    if (
      !window.confirm(
        `Delete "${doc.title}"? Collaborators will lose access immediately.`
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      await fetchDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleSaveRename(docId: string) {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    try {
      const res = await fetch(`/api/documents/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rename failed");
      setRenamingId(null);
      await fetchDocuments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rename failed");
    }
  }

  const counts = useMemo(() => {
    const owned = documents.filter((d) => d.permission === "owner").length;
    const shared = documents.filter((d) => d.permission !== "owner").length;
    return { all: documents.length, owned, shared };
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (scope === "owned" && d.permission !== "owner") return false;
      if (scope === "shared" && d.permission === "owner") return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.excerpt.toLowerCase().includes(q) ||
        d.owner.name.toLowerCase().includes(q)
      );
    });
  }, [documents, scope, search]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <AuthGate
        users={users}
        onSelectUser={handleSwitchUser}
        onCreateAndSignIn={handleCreateAndSwitch}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  Ajaia Docs
                </span>
                <span className="hidden items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 sm:inline-flex">
                  <Database className="h-3 w-3" />
                  {backendName === "postgres" ? "Postgres" : "Local Store"}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Shared rich-text workspace
              </p>
            </div>
          </div>

          <UserSwitcher
            currentUser={currentUser}
            users={users}
            onSwitchUser={handleSwitchUser}
            onCreateAndSwitch={handleCreateAndSwitch}
            onLogout={handleLogout}
          />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {/* Action Hero */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Documents
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Create, format, import from{" "}
              <span className="font-mono text-xs text-slate-700">
                .txt / .md / .docx
              </span>
              , and collaborate with role-based access.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
            >
              <FileUp className="h-4 w-4 text-slate-500" />
              Import File
            </button>
            <button
              type="button"
              disabled={creating}
              onClick={handleCreateDocument}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {creating ? "Creating..." : "New Document"}
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
            {(
              [
                { id: "all", label: "All", count: counts.all },
                { id: "owned", label: "Owned by me", count: counts.owned },
                { id: "shared", label: "Shared with me", count: counts.shared },
              ] as const
            ).map((tab) => {
              const active = scope === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScope(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, text, or owner..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Document List */}
        <div className="mt-5 space-y-3">
          {filteredDocs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <FileText className="mx-auto h-8 w-8 text-slate-300" />
              <h2 className="mt-3 text-sm font-semibold text-slate-800">
                No documents match this view
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {scope === "shared"
                  ? "No documents have been shared with this account yet. Try switching users or sharing a doc."
                  : "Create a new document or import a .txt, .md, or .docx file to get started."}
              </p>
            </div>
          ) : (
            filteredDocs.map((doc) => {
              const isRenaming = renamingId === doc.id;
              const canEdit = doc.permission !== "viewer";
              const isOwner = doc.permission === "owner";

              return (
                <div
                  key={doc.id}
                  className="group flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-200 hover:shadow-md sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSaveRename(doc.id);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            autoFocus
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") setRenamingId(null);
                            }}
                            className="rounded-lg border border-indigo-400 px-2.5 py-1 text-sm font-semibold text-slate-900 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-md bg-indigo-600 p-1.5 text-white hover:bg-indigo-700"
                            aria-label="Confirm rename"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"
                            aria-label="Cancel rename"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => router.push(`/docs/${doc.id}`)}
                          className="truncate text-left text-base font-semibold text-slate-900 transition hover:text-indigo-600"
                        >
                          {doc.title}
                        </button>
                      )}

                      <PermissionBadge permission={doc.permission} />

                      {doc.sourceFileName && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
                          {doc.sourceFileName}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 line-clamp-1 text-sm text-slate-500">
                      {doc.excerpt}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>
                        Owner:{" "}
                        <strong className="font-medium text-slate-700">
                          {doc.owner.id === currentUser.id
                            ? "You"
                            : doc.owner.name}
                        </strong>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {doc.sharesCount === 0
                          ? "Private"
                          : `Shared with ${doc.sharesCount}`}
                      </span>
                      <span>
                        Edited by {doc.lastEditedBy.name} ·{" "}
                        {formatUpdatedAt(doc.updatedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => router.push(`/docs/${doc.id}`)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {canEdit ? "Open" : "View"}
                    </button>

                    {canEdit && !isRenaming && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(doc.id);
                          setRenameDraft(doc.title);
                        }}
                        title="Rename document"
                        aria-label={`Rename ${doc.title}`}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleOpenShare(doc.id)}
                      title={
                        isOwner ? "Share document" : "View collaborators"
                      }
                      aria-label={`Share ${doc.title}`}
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(doc)}
                        title="Delete document"
                        aria-label={`Delete ${doc.title}`}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(created) => {
          router.push(`/docs/${created.id}`);
        }}
      />

      {shareDoc && (
        <ShareModal
          open={Boolean(shareDoc)}
          onClose={() => setShareDoc(null)}
          document={shareDoc}
          allUsers={users}
          onUpdated={(updated) => {
            setShareDoc(updated);
            void fetchDocuments();
          }}
        />
      )}
    </div>
  );
}

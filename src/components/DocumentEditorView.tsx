"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { DocumentDetail, User } from "@/lib/types";
import { countWords, htmlToMarkdown } from "@/lib/sanitize";
import { AuthGate } from "./AuthGate";
import { ImportModal } from "./ImportModal";
import { PermissionBadge } from "./PermissionBadge";
import { RichTextEditor } from "./RichTextEditor";
import { ShareModal } from "./ShareModal";
import { UserSwitcher } from "./UserSwitcher";
import {
  ArrowLeft,
  Check,
  Download,
  FileText,
  FileUp,
  Loader2,
  Save,
  Share2,
  ShieldAlert,
} from "lucide-react";

type SaveState = "saved" | "dirty" | "saving" | "error";

export function DocumentEditorView({ documentId }: { documentId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [title, setTitle] = useState("");
  const [contentHtml, setContentHtml] = useState("<p></p>");
  const [externalVersion, setExternalVersion] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [accessError, setAccessError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ title: string; contentHtml: string } | null>(null);
  const lastSavedRef = useRef<{ title: string; contentHtml: string }>({
    title: "",
    contentHtml: "<p></p>",
  });

  const loadDocument = useCallback(async () => {
    setAccessError(null);
    const res = await fetch(`/api/documents/${documentId}`);
    const data = await res.json();
    if (!res.ok) {
      setDoc(null);
      setAccessError(data.error || "Unable to open this document.");
      return;
    }
    const loaded = data.document as DocumentDetail;
    setDoc(loaded);
    setTitle(loaded.title);
    setContentHtml(loaded.contentHtml);
    lastSavedRef.current = {
      title: loaded.title,
      contentHtml: loaded.contentHtml,
    };
    pendingRef.current = null;
    setSaveState("saved");
    setExternalVersion((v) => v + 1);
  }, [documentId]);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await fetch("/api/auth/me");
      const meData = await meRes.json();
      setUsers(meData.users ?? []);

      if (meData.user) {
        setCurrentUser(meData.user as User);
        await loadDocument();
        return;
      }

      if ((meData.users?.length ?? 0) > 0) {
        const defaultUserId = meData.users[0].id;
        const switchRes = await fetch("/api/auth/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: defaultUserId }),
        });
        const switchData = await switchRes.json();
        if (switchRes.ok && switchData.user) {
          setCurrentUser(switchData.user as User);
          setUsers(switchData.users ?? meData.users);
          await loadDocument();
          return;
        }
      }
      setCurrentUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadDocument]);

  useEffect(() => {
    void bootstrap();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [bootstrap]);

  const canEdit = doc ? doc.permission !== "viewer" : false;

  const persistDraft = useCallback(
    async (draft: { title: string; contentHtml: string }) => {
      if (!doc || doc.permission === "viewer") return;
      const cleanTitle = draft.title.trim() || "Untitled Document";

      if (
        cleanTitle === lastSavedRef.current.title &&
        draft.contentHtml === lastSavedRef.current.contentHtml
      ) {
        setSaveState("saved");
        return;
      }

      setSaveState("saving");
      setSaveError(null);
      try {
        const res = await fetch(`/api/documents/${doc.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: cleanTitle,
            contentHtml: draft.contentHtml,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Could not save changes");
        }
        const saved = data.document as DocumentDetail;
        setDoc(saved);
        lastSavedRef.current = {
          title: saved.title,
          contentHtml: saved.contentHtml,
        };
        pendingRef.current = null;
        setSaveState("saved");
      } catch (err) {
        setSaveState("error");
        setSaveError(err instanceof Error ? err.message : "Save failed");
      }
    },
    [doc]
  );

  const scheduleAutoSave = useCallback(
    (nextTitle: string, nextHtml: string) => {
      if (!canEdit) return;
      pendingRef.current = { title: nextTitle, contentHtml: nextHtml };
      setSaveState("dirty");
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (pendingRef.current) {
          void persistDraft(pendingRef.current);
        }
      }, 900);
    },
    [canEdit, persistDraft]
  );

  function handleTitleChange(nextTitle: string) {
    if (!canEdit) return;
    setTitle(nextTitle);
    scheduleAutoSave(nextTitle, contentHtml);
  }

  function handleContentChange(nextHtml: string) {
    if (!canEdit) return;
    setContentHtml(nextHtml);
    scheduleAutoSave(title, nextHtml);
  }

  const handleManualSave = useCallback(async () => {
    if (!canEdit) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    await persistDraft({ title, contentHtml });
  }, [canEdit, contentHtml, persistDraft, title]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleManualSave();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleManualSave]);

  async function handleSwitchUser(userId: string) {
    if (timerRef.current) clearTimeout(timerRef.current);
    const res = await fetch("/api/auth/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not switch user");
    setCurrentUser(data.user as User);
    setUsers(data.users as User[]);
    await loadDocument();
  }

  async function handleCreateAndSwitch(input: { name: string; email: string }) {
    if (timerRef.current) clearTimeout(timerRef.current);
    const res = await fetch("/api/auth/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not create user");
    setCurrentUser(data.user as User);
    setUsers(data.users as User[]);
    await loadDocument();
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setCurrentUser(null);
    setDoc(null);
  }

  function handleExportMarkdown() {
    if (!doc) return;
    const md = `# ${title.trim() || doc.title}\n\n${htmlToMarkdown(contentHtml)}\n`;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = window.document.createElement("a");
    const safeName = (title.trim() || doc.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    link.href = url;
    link.download = `${safeName || "document"}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const wordCount = useMemo(() => countWords(contentHtml), [contentHtml]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Opening document...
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
    <div className="min-h-screen bg-slate-100/70">
      {/* Top Document Header (65px height matches sticky toolbar offset) */}
      <header className="sticky top-0 z-30 h-[65px] border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              aria-label="Back to workspace"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Docs</span>
            </button>

            <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white sm:flex">
              <FileText className="h-4 w-4" />
            </div>

            {doc ? (
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={title}
                    disabled={!canEdit}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    onBlur={() => {
                      if (canEdit && title.trim() !== lastSavedRef.current.title) {
                        void handleManualSave();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.currentTarget.blur();
                      }
                    }}
                    aria-label="Document title"
                    className="w-full max-w-xs truncate rounded-md border border-transparent px-1.5 py-0.5 text-sm font-semibold text-slate-900 hover:border-slate-200 focus:border-indigo-500 focus:bg-white focus:outline-none disabled:cursor-default disabled:hover:border-transparent sm:max-w-sm"
                  />
                  <PermissionBadge permission={doc.permission} />
                </div>
                <div className="hidden items-center gap-2 px-1.5 text-[11px] text-slate-500 md:flex">
                  <span>Owner: {doc.owner.name}</span>
                  <span>·</span>
                  <span>Last edited by {doc.lastEditedBy.name}</span>
                  <span>·</span>
                  {saveState === "saving" && (
                    <span className="inline-flex items-center gap-1 text-indigo-600">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving...
                    </span>
                  )}
                  {saveState === "dirty" && (
                    <span className="text-amber-600">Unsaved changes</span>
                  )}
                  {saveState === "saved" && (
                    <span className="inline-flex items-center gap-1 text-emerald-700">
                      <Check className="h-3 w-3" />
                      Saved
                    </span>
                  )}
                  {saveState === "error" && (
                    <span className="text-rose-600">
                      {saveError || "Save error"}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <span className="text-sm font-semibold text-slate-700">
                Document Access
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {doc && canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => void handleManualSave()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-3"
                  title="Save now (Ctrl+S)"
                  aria-label="Save document"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:px-3"
                  title="Import .txt, .md, or .docx into this draft"
                  aria-label="Import file into draft"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Import</span>
                </button>
              </>
            )}

            {doc && (
              <>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:inline-flex"
                  title="Export as Markdown (.md)"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .md
                </button>

                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                  {doc.collaborators.length > 0 && (
                    <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                      {doc.collaborators.length}
                    </span>
                  )}
                </button>
              </>
            )}

            <UserSwitcher
              currentUser={currentUser}
              users={users}
              onSwitchUser={handleSwitchUser}
              onCreateAndSwitch={handleCreateAndSwitch}
              onLogout={handleLogout}
            />
          </div>
        </div>
      </header>

      {accessError || !doc ? (
        <div className="mx-auto mt-16 max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-paper">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">
            Access Restricted
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {accessError || "This document could not be found."}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Signed in as <strong>{currentUser.name}</strong>. Switch accounts
            above or return to your workspace.
          </p>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="mt-5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Back to All Documents
          </button>
        </div>
      ) : (
        <RichTextEditor
          contentHtml={contentHtml}
          externalVersion={externalVersion}
          canEdit={canEdit}
          onChangeHtml={handleContentChange}
          wordCount={wordCount}
        />
      )}

      {doc && (
        <>
          <ShareModal
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            document={doc}
            allUsers={users}
            onUpdated={(updated) => setDoc(updated)}
          />
          <ImportModal
            open={importOpen}
            onClose={() => setImportOpen(false)}
            targetDocumentId={doc.id}
            targetDocumentTitle={title || doc.title}
            onImported={(updated) => {
              setDoc(updated);
              setTitle(updated.title);
              setContentHtml(updated.contentHtml);
              lastSavedRef.current = {
                title: updated.title,
                contentHtml: updated.contentHtml,
              };
              setSaveState("saved");
              setExternalVersion((v) => v + 1);
            }}
          />
        </>
      )}
    </div>
  );
}

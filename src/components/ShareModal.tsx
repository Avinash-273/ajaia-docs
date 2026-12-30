"use client";

import { useState } from "react";
import type { DocumentDetail, ShareRole, User } from "@/lib/types";
import {
  Check,
  Copy,
  Crown,
  Link2,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  document: DocumentDetail;
  allUsers: User[];
  onUpdated: (doc: DocumentDetail) => void;
}

export function ShareModal({
  open,
  onClose,
  document,
  allUsers,
  onUpdated,
}: ShareModalProps) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isOwner = document.permission === "owner";
  const alreadySharedIds = new Set(
    document.collaborators.map((c) => c.user.id)
  );
  const suggestedTeammates = allUsers.filter(
    (u) => u.id !== document.ownerId && !alreadySharedIds.has(u.id)
  );

  async function grantAccess(targetEmail: string, targetRole: ShareRole) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${document.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, role: targetRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not update sharing settings");
      }
      setEmail("");
      onUpdated(data.document as DocumentDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Share update failed");
    } finally {
      setBusy(false);
    }
  }

  async function revokeAccess(userId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/documents/${document.id}/shares/${userId}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not revoke access");
      }
      onUpdated(data.document as DocumentDetail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revoke failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyLink() {
    const shareUrl = `${window.location.origin}/docs/${document.id}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="min-w-0 pr-4">
            <h2
              id="share-modal-title"
              className="truncate text-base font-semibold text-slate-900"
            >
              Share &ldquo;{document.title}&rdquo;
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isOwner
                ? "Grant Editor (can edit & rename) or Viewer (read-only) access."
                : "Only the document owner can modify sharing permissions."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close share modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {isOwner && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!email.trim()) {
                  setError("Enter a teammate's email address.");
                  return;
                }
                void grantAccess(email.trim(), role);
              }}
              className="space-y-2.5"
            >
              <div className="flex gap-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter teammate email (e.g. alex@ajaia.dev)"
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as ShareRole)}
                  aria-label="Access role"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Share
                </button>
              </div>

              {suggestedTeammates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-500">Quick add:</span>
                  {suggestedTeammates.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void grantAccess(u.email, role)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      + {u.name} ({u.email})
                    </button>
                  ))}
                </div>
              )}
            </form>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              People with Access
            </p>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {/* Owner row */}
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: document.owner.avatarColor }}
                  >
                    {document.owner.name[0]?.toUpperCase()}
                  </span>
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      {document.owner.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {document.owner.email}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
                  <Crown className="h-3 w-3" />
                  Owner
                </span>
              </div>

              {document.collaborators.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-slate-500">
                  Not shared with anyone else yet.
                </div>
              ) : (
                document.collaborators.map((collab) => (
                  <div
                    key={collab.shareId}
                    className="flex items-center justify-between px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: collab.user.avatarColor }}
                      >
                        {collab.user.name[0]?.toUpperCase()}
                      </span>
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {collab.user.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {collab.user.email}
                        </div>
                      </div>
                    </div>

                    {isOwner ? (
                      <div className="flex items-center gap-1.5">
                        <select
                          value={collab.role}
                          disabled={busy}
                          onChange={(e) =>
                            void grantAccess(
                              collab.user.email,
                              e.target.value as ShareRole
                            )
                          }
                          aria-label={`Change role for ${collab.user.name}`}
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="editor">Editor</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void revokeAccess(collab.user.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title={`Revoke ${collab.user.name}'s access`}
                          aria-label={`Remove ${collab.user.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                        {collab.role}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Link copied
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <Copy className="hidden" />
                  Copy document link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

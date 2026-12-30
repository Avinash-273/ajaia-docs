"use client";

import { useState } from "react";
import type { User } from "@/lib/types";
import { FileText, ArrowRight, UserPlus } from "lucide-react";

interface AuthGateProps {
  users: User[];
  onSelectUser: (userId: string) => Promise<void>;
  onCreateAndSignIn: (input: { name: string; email: string }) => Promise<void>;
}

export function AuthGate({
  users,
  onSelectUser,
  onCreateAndSignIn,
}: AuthGateProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError("Please enter both your name and email.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreateAndSignIn({ name: name.trim(), email: email.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-paper">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              Ajaia Docs
            </h1>
            <p className="text-xs text-slate-500">
              Lightweight collaborative workspace
            </p>
          </div>
        </div>

        <div className="mt-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Quick Demo Sign-In
          </p>
          <div className="mt-2.5 space-y-2">
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await onSelectUser(u.id);
                  setBusy(false);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: u.avatarColor }}
                  >
                    {u.name[0]?.toUpperCase()}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {u.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {u.email} · {u.roleTitle}
                    </div>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
            ))}
          </div>
        </div>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs text-slate-400">or create a new user</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form onSubmit={handleCustomSubmit} className="space-y-2.5">
          <input
            type="text"
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="email"
            placeholder="Work email (e.g. jordan@ajaia.dev)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {error && (
            <p className="rounded-md bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            Sign In / Create Account
          </button>
        </form>
      </div>
    </div>
  );
}

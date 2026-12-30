"use client";

import { useState, useRef, useEffect } from "react";
import type { User } from "@/lib/types";
import { Check, ChevronDown, LogOut, UserPlus } from "lucide-react";

interface UserSwitcherProps {
  currentUser: User;
  users: User[];
  onSwitchUser: (userId: string) => Promise<void>;
  onCreateAndSwitch: (input: { name: string; email: string }) => Promise<void>;
  onLogout: () => Promise<void>;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function UserSwitcher({
  currentUser,
  users,
  onSwitchUser,
  onCreateAndSwitch,
  onLogout,
}: UserSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  async function handleSelect(userId: string) {
    setBusy(true);
    setError(null);
    try {
      await onSwitchUser(userId);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch user");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError("Name and email are required.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreateAndSwitch({ name: name.trim(), email: email.trim() });
      setName("");
      setEmail("");
      setShowCreate(false);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create user");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
        aria-label="Switch active user account"
      >
        <span
          className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold text-white"
          style={{ backgroundColor: currentUser.avatarColor }}
        >
          {getInitials(currentUser.name)}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-xs font-semibold leading-tight text-slate-900">
            {currentUser.name}
          </span>
          <span className="block text-[11px] leading-tight text-slate-500">
            {currentUser.roleTitle}
          </span>
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="border-b border-slate-100 px-2.5 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Switch Workspace Account
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Test ownership, editor, and viewer permissions in one click.
            </p>
          </div>

          <div className="mt-1.5 max-h-56 space-y-1 overflow-y-auto">
            {users.map((u) => {
              const active = u.id === currentUser.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSelect(u.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left transition ${
                    active ? "bg-indigo-50/70" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: u.avatarColor }}
                    >
                      {getInitials(u.name)}
                    </span>
                    <div>
                      <div className="text-sm font-medium text-slate-900">
                        {u.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {u.email} · {u.roleTitle}
                      </div>
                    </div>
                  </div>
                  {active && <Check className="h-4 w-4 text-indigo-600" />}
                </button>
              );
            })}
          </div>

          {error && (
            <p className="mt-2 rounded-md bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700">
              {error}
            </p>
          )}

          {showCreate ? (
            <form
              onSubmit={handleCreate}
              className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5"
            >
              <input
                type="text"
                placeholder="Full name (e.g. Jordan Lee)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="email"
                placeholder="Email (e.g. jordan@ajaia.dev)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/70"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Create & Switch
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
              >
                <UserPlus className="h-3.5 w-3.5" />
                New user account
              </button>
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await onLogout();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

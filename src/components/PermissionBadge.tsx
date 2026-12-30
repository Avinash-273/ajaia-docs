"use client";

import type { DocumentPermission } from "@/lib/types";
import { Crown, Eye, Pencil } from "lucide-react";

export function PermissionBadge({
  permission,
}: {
  permission: DocumentPermission;
}) {
  if (permission === "owner") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200">
        <Crown className="h-3 w-3" />
        Owner
      </span>
    );
  }

  if (permission === "editor") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <Pencil className="h-3 w-3" />
        Shared · Editor
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
      <Eye className="h-3 w-3" />
      Shared · Viewer
    </span>
  );
}

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import { listAdminAuditHistory } from "../../api/admin";

export function AdminAuditHistory() {
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "audit-history"],
    queryFn: () => listAdminAuditHistory({ limit: 150 }),
    refetchInterval: 30_000,
  });

  const filtered = (data || []).filter((ev) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      ev.event_type.toLowerCase().includes(q) ||
      ev.emergency_id.toLowerCase().includes(q) ||
      (ev.new_status || "").toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Audit History"
          subtitle="Immutable log of emergency lifecycle transitions and system actions"
          actions={
            <div className="flex items-center gap-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search event, case ID, status..."
                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => refetch()}
                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50"
              >
                Refresh
              </button>
            </div>
          }
        />

        {isLoading ? (
          <SkeletonCard />
        ) : isError ? (
          <ErrorState
            message="Failed to load audit history."
            onRetry={() => refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No audit events found"
            description="No immutable audit records match the current filter."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-[13px]">
              <thead className="bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">Case ID</th>
                  <th className="px-4 py-3">Transition</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 text-zinc-600 tabular-nums whitespace-nowrap">
                      {new Date(ev.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-semibold text-zinc-900">
                      {ev.event_type}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-zinc-700">
                      {ev.emergency_id.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="px-4 py-3 text-[12px] text-zinc-700">
                      {ev.previous_status || "INITIAL"} →{" "}
                      <span className="font-semibold text-emerald-700">
                        {ev.new_status || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-zinc-500 max-w-xs truncate">
                      {ev.details ? JSON.stringify(ev.details) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}

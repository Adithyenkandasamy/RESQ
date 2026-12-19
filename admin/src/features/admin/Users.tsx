import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import { listAdminUsers, updateAdminUser, type AdminUser } from "../../api/admin";

const ROLE_TABS = [
  { key: "CITIZEN", label: "Common People" },
  { key: "AMBULANCE_CREW", label: "Ambulance Drivers" },
  { key: "HOSPITAL_STAFF", label: "Hospitals" },
  { key: "ADMIN", label: "Admins" },
] as const;

export function AdminUsers() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<string>("CITIZEN");
  const [search, setSearch] = useState("");
  const [pendingAction, setPendingAction] = useState<AdminUser | null>(null);
  const [reason, setReason] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "users", activeTab],
    queryFn: () => listAdminUsers({ role: activeTab }),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      updateAdminUser(id, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
      setPendingAction(null);
      setReason("");
    },
  });

  const filtered = (data || []).filter((u) =>
    search.trim()
      ? u.email.toLowerCase().includes(search.trim().toLowerCase())
      : true
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Users"
          subtitle="Database-backed account management by role"
          actions={
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by email..."
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 focus:border-emerald-600 focus:outline-none"
            />
          }
        />

        {/* Role-Separated Tabs */}
        <div
          role="tablist"
          aria-label="User role tabs"
          className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3"
        >
          {ROLE_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-md px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                  isActive
                    ? "bg-zinc-900 text-white"
                    : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <SkeletonCard />
        ) : isError ? (
          <ErrorState message="Failed to load users." onRetry={() => refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No accounts found"
            description="No database accounts match this role tab and search filter."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-[13px]">
              <thead className="bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-4 py-3">Account Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 font-medium text-zinc-900">
                      {u.email}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">{u.role}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          u.is_active
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-zinc-300 bg-zinc-100 text-zinc-600"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            u.is_active ? "bg-emerald-600" : "bg-zinc-500"
                          }`}
                        />
                        {u.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-500 tabular-nums">
                      {new Date(u.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setPendingAction(u)}
                        className={`rounded-md border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                          u.is_active
                            ? "border-red-200 text-red-700 hover:bg-red-50"
                            : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        {u.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Sensitive Action Confirmation Modal */}
        {pendingAction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4"
            >
              <h2 className="text-base font-bold text-zinc-900">
                {pendingAction.is_active ? "Deactivate Account" : "Activate Account"}
              </h2>
              <p className="text-[13px] text-zinc-600">
                Change status for <strong>{pendingAction.email}</strong> from{" "}
                <strong>{pendingAction.is_active ? "ACTIVE" : "INACTIVE"}</strong> to{" "}
                <strong>{pendingAction.is_active ? "INACTIVE" : "ACTIVE"}</strong>. This
                action is recorded in system oversight logs.
              </p>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  Reason (optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Administrative reason for audit log"
                  className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingAction(null);
                    setReason("");
                  }}
                  className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={toggleActive.isPending}
                  onClick={() =>
                    toggleActive.mutate({
                      id: pendingAction.id,
                      is_active: !pendingAction.is_active,
                    })
                  }
                  className={`rounded-md px-3.5 py-2 text-[13px] font-semibold text-white disabled:opacity-50 ${
                    pendingAction.is_active
                      ? "bg-red-600 hover:bg-red-700"
                      : "bg-emerald-600 hover:bg-emerald-700"
                  }`}
                >
                  {toggleActive.isPending
                    ? "Saving..."
                    : pendingAction.is_active
                    ? "Confirm Deactivate"
                    : "Confirm Activate"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

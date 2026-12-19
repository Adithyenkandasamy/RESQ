import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import { listAdminUsers, updateAdminUser } from "../../api/admin";

export function AdminUsers() {
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "users", roleFilter],
    queryFn: () => listAdminUsers({ role: roleFilter || undefined }),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      updateAdminUser(id, { is_active }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Users"
          subtitle="Account access and role management"
          actions={
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 rounded-md border border-outline-variant bg-white px-3 text-[13px] text-navy focus:border-primary focus:outline-none"
            >
              <option value="">All roles</option>
              <option value="ADMIN">Admin</option>
              <option value="HOSPITAL_STAFF">Hospital Staff</option>
              <option value="AMBULANCE_CREW">Ambulance Crew</option>
              <option value="CITIZEN">Citizen</option>
            </select>
          }
        />

        {isLoading ? (
          <SkeletonCard />
        ) : isError ? (
          <ErrorState
            message="Failed to load users."
            onRetry={() => refetch()}
          />
        ) : !data || data.length === 0 ? (
          <EmptyState
            title="No users found"
            description="No user accounts match the selected role filter."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-outline-variant bg-white shadow-sm">
            <table className="min-w-full divide-y divide-outline-variant text-left text-[13px]">
              <thead className="bg-surface-low text-[11px] font-semibold uppercase tracking-wide text-navy-secondary">
                <tr>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {data.map((u) => (
                  <tr key={u.id} className="hover:bg-surface-low/60">
                    <td className="px-4 py-3 font-medium text-navy">{u.email}</td>
                    <td className="px-4 py-3 text-navy-secondary">{u.role}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          u.is_active
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {u.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={toggleActive.isPending}
                        onClick={() =>
                          toggleActive.mutate({ id: u.id, is_active: !u.is_active })
                        }
                        className="rounded-md border border-outline-variant px-2.5 py-1 text-[12px] font-medium text-navy hover:bg-surface-low disabled:opacity-50"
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
      </div>
    </AppShell>
  );
}

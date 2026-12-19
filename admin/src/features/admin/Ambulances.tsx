import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import {
  approveAdminAmbulance,
  listAdminAmbulances,
  rejectAdminAmbulance,
} from "../../api/admin";

const STATUS_BADGE: Record<string, string> = {
  AVAILABLE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  BUSY: "bg-amber-50 text-amber-700 border-amber-200",
  EN_ROUTE: "bg-blue-50 text-blue-700 border-blue-200",
  OUT_OF_SERVICE: "bg-red-50 text-red-700 border-red-200",
};

const VERIFY_BADGE: Record<string, string> = {
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

export function AdminAmbulances() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "ambulances", statusFilter, search],
    queryFn: () =>
      listAdminAmbulances({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
    refetchInterval: 30_000,
  });

  const approveMut = useMutation({
    mutationFn: (id: string) => approveAdminAmbulance(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "ambulances"] }),
  });

  const rejectMut = useMutation({
    mutationFn: (id: string) => rejectAdminAmbulance(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin", "ambulances"] }),
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Ambulances"
          subtitle="Fleet verification, availability, and live GPS"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search unit ID..."
                className="h-9 rounded-md border border-outline-variant bg-white px-3 text-[13px] text-navy focus:border-primary focus:outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-md border border-outline-variant bg-white px-3 text-[13px] text-navy focus:border-primary focus:outline-none"
              >
                <option value="">All statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="BUSY">Busy</option>
                <option value="EN_ROUTE">En Route</option>
                <option value="OUT_OF_SERVICE">Out of Service</option>
              </select>
            </div>
          }
        />

        {isLoading ? (
          <SkeletonCard />
        ) : isError ? (
          <ErrorState
            message="Failed to load ambulance fleet."
            onRetry={() => refetch()}
          />
        ) : !data || data.length === 0 ? (
          <EmptyState
            title="No ambulances found"
            description="No registered ambulance units match the current filter."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-outline-variant bg-white shadow-sm">
            <table className="min-w-full divide-y divide-outline-variant text-left text-[13px]">
              <thead className="bg-surface-low text-[11px] font-semibold uppercase tracking-wide text-navy-secondary">
                <tr>
                  <th className="px-4 py-3">Unit ID</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Last Coordinates</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {data.map((amb) => (
                  <tr key={amb.id} className="hover:bg-surface-low/60">
                    <td className="px-4 py-3 font-semibold text-navy">
                      {amb.registration_identifier}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          VERIFY_BADGE[amb.verification_status] ??
                          "bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                      >
                        {amb.verification_status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE[amb.operational_status] ??
                          "bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                      >
                        {amb.operational_status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-navy-secondary">
                      {amb.contact_number || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-navy-secondary">
                      {amb.latitude != null && amb.longitude != null
                        ? `${amb.latitude.toFixed(4)}, ${amb.longitude.toFixed(4)}`
                        : "No GPS fix"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {amb.verification_status !== "APPROVED" && (
                          <button
                            type="button"
                            disabled={approveMut.isPending}
                            onClick={() => approveMut.mutate(amb.id)}
                            className="rounded-md bg-emerald-600 px-2.5 py-1 text-[12px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Approve
                          </button>
                        )}
                        {amb.verification_status !== "REJECTED" && (
                          <button
                            type="button"
                            disabled={rejectMut.isPending}
                            onClick={() => rejectMut.mutate(amb.id)}
                            className="rounded-md border border-red-200 px-2.5 py-1 text-[12px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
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

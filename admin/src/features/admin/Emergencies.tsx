import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import { StatusBadge } from "../../components/StatusBadge";
import { listAdminEmergencies } from "../../api/admin";

export function AdminEmergencies() {
  const [statusFilter, setStatusFilter] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "emergencies", statusFilter],
    queryFn: () =>
      listAdminEmergencies({
        status: statusFilter || undefined,
        limit: 50,
      }),
    refetchInterval: 15_000,
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Emergencies"
          subtitle="Active and recent incident monitoring"
          actions={
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-outline-variant bg-white px-3 text-[13px] text-navy focus:border-primary focus:outline-none"
            >
              <option value="">All statuses</option>
              <option value="CREATED">Created</option>
              <option value="ASSESSMENT_IN_PROGRESS">Assessment</option>
              <option value="SEARCHING_HOSPITAL">Searching Hospital</option>
              <option value="ACCEPTANCE_PENDING">Acceptance Pending</option>
              <option value="HOSPITAL_CONFIRMED">Hospital Confirmed</option>
              <option value="TRANSPORTING">Transporting</option>
              <option value="ARRIVED">Arrived</option>
              <option value="HANDOVER_COMPLETED">Handover Completed</option>
              <option value="ESCALATION_REQUIRED">Escalation Required</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          }
        />

        {isLoading ? (
          <SkeletonCard />
        ) : isError ? (
          <ErrorState
            message="Failed to load emergencies."
            onRetry={() => refetch()}
          />
        ) : !data || data.length === 0 ? (
          <EmptyState
            title="No emergencies found"
            description="No emergency incidents match the selected status filter."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-outline-variant bg-white shadow-sm">
            <table className="min-w-full divide-y divide-outline-variant text-left text-[13px]">
              <thead className="bg-surface-low text-[11px] font-semibold uppercase tracking-wide text-navy-secondary">
                <tr>
                  <th className="px-4 py-3">Case ID</th>
                  <th className="px-4 py-3">Incident Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Reported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {data.map((em) => (
                  <tr key={em.id} className="hover:bg-surface-low/60">
                    <td className="px-4 py-3 font-mono text-[12px] font-semibold text-navy">
                      {em.id.slice(0, 8).toUpperCase()}
                    </td>
                    <td className="px-4 py-3 font-medium text-navy">
                      {em.incident_type}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge type="emergency" status={em.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px] text-navy-secondary">
                      {em.incident_latitude != null && em.incident_longitude != null
                        ? `${em.incident_latitude.toFixed(4)}, ${em.incident_longitude.toFixed(4)}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-navy-secondary">
                      {new Date(em.created_at).toLocaleString()}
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

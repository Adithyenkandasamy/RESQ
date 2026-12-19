import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import { StatusBadge } from "../../components/StatusBadge";
import { listAdminEmergencies, type AdminEmergencySummary } from "../../api/admin";

const STATUS_TABS = [
  { key: "", label: "All Cases" },
  { key: "CREATED", label: "New / Unassigned" },
  { key: "ACCEPTANCE_PENDING", label: "Hospital Pending" },
  { key: "HOSPITAL_CONFIRMED", label: "Confirmed" },
  { key: "TRANSPORTING", label: "En Route" },
  { key: "ESCALATION_REQUIRED", label: "Escalated" },
  { key: "HANDOVER_COMPLETED", label: "Completed" },
] as const;

export function AdminEmergencies() {
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<AdminEmergencySummary | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "emergencies", statusFilter],
    queryFn: () =>
      listAdminEmergencies({
        status: statusFilter || undefined,
        limit: 100,
      }),
    refetchInterval: 15_000,
  });

  const filtered = (data || []).filter((em) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      em.id.toLowerCase().includes(q) ||
      em.incident_type.toLowerCase().includes(q) ||
      em.status.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell>
      <div className="space-y-5">
        <PageHeader
          title="Emergency Cases"
          subtitle="Live incident coordination, escalation monitoring, and dispatch tracking"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search case ID or type..."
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

        {/* Status Filter Strip */}
        <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key || "all"}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                  active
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
          <ErrorState
            message="Failed to load emergencies."
            onRetry={() => refetch()}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No emergencies found"
            description="No emergency incidents match the selected status and search filter."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-[13px]">
              <thead className="bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-4 py-3">Case ID</th>
                  <th className="px-4 py-3">Incident Type</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assignment</th>
                  <th className="px-4 py-3">Coordinates</th>
                  <th className="px-4 py-3">Reported</th>
                  <th className="px-4 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((em) => {
                  const isEscalated = em.status === "ESCALATION_REQUIRED";
                  const isUnassigned = !em.assigned_ambulance_id;
                  return (
                    <tr
                      key={em.id}
                      className={`hover:bg-zinc-50 transition-colors ${
                        isEscalated ? "border-l-4 border-l-red-600 bg-red-50/30" : ""
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-[12px] font-bold text-zinc-900">
                        {em.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td className="px-4 py-3 font-semibold text-zinc-900">
                        {em.incident_type}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge type="emergency" status={em.status} />
                      </td>
                      <td className="px-4 py-3 text-[12px]">
                        {isUnassigned ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Unassigned
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                            Assigned
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-zinc-600">
                        {em.incident_latitude != null && em.incident_longitude != null
                          ? `${em.incident_latitude.toFixed(4)}, ${em.incident_longitude.toFixed(4)}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-zinc-600 tabular-nums">
                        {new Date(em.created_at).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelected(em)}
                          className="rounded-md border border-zinc-200 px-2.5 py-1 text-[12px] font-semibold text-zinc-800 hover:bg-zinc-100"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Case Detail Modal / Drawer */}
        {selected && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/45">
            <div
              role="dialog"
              aria-modal="true"
              className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-950 px-5 py-4 text-white">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    Case Summary
                  </p>
                  <h2 className="font-mono text-base font-bold">
                    #{selected.id.slice(0, 8).toUpperCase()} · {selected.incident_type}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs font-semibold text-zinc-200 hover:bg-zinc-800"
                >
                  Close
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-[13px]">
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold uppercase text-zinc-500">
                    Lifecycle Status
                  </span>
                  <div>
                    <StatusBadge type="emergency" status={selected.status} />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <div className="rounded-lg border border-zinc-200 p-3.5">
                    <span className="text-[11px] font-semibold uppercase text-zinc-500 block">
                      Full Case ID
                    </span>
                    <span className="font-mono text-xs text-zinc-900 break-all">
                      {selected.id}
                    </span>
                  </div>
                  <div className="rounded-lg border border-zinc-200 p-3.5">
                    <span className="text-[11px] font-semibold uppercase text-zinc-500 block">
                      Assigned Ambulance
                    </span>
                    <span className="font-mono text-xs text-zinc-900">
                      {selected.assigned_ambulance_id
                        ? selected.assigned_ambulance_id.slice(0, 8).toUpperCase()
                        : "Waiting for ambulance acceptance"}
                    </span>
                  </div>
                  <div className="rounded-lg border border-zinc-200 p-3.5">
                    <span className="text-[11px] font-semibold uppercase text-zinc-500 block">
                      Confirmed Hospital
                    </span>
                    <span className="font-mono text-xs text-zinc-900">
                      {selected.confirmed_hospital_id
                        ? selected.confirmed_hospital_id.slice(0, 8).toUpperCase()
                        : "Pending hospital confirmation"}
                    </span>
                  </div>
                  <div className="rounded-lg border border-zinc-200 p-3.5 space-y-2">
                    <span className="text-[11px] font-semibold uppercase text-zinc-500 block">
                      Scene Location
                    </span>
                    <span className="font-mono text-xs text-zinc-900 block">
                      {selected.incident_latitude != null &&
                      selected.incident_longitude != null
                        ? `${selected.incident_latitude.toFixed(5)}, ${selected.incident_longitude.toFixed(5)}`
                        : "Not provided"}
                    </span>
                    {selected.incident_latitude != null &&
                      selected.incident_longitude != null && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${selected.incident_latitude},${selected.incident_longitude}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Open Scene in Google Maps →
                        </a>
                      )}
                  </div>
                  <div className="rounded-lg border border-zinc-200 p-3.5 text-xs text-zinc-600 space-y-1 tabular-nums">
                    <div>
                      <strong>Reported:</strong>{" "}
                      {new Date(selected.created_at).toLocaleString()}
                    </div>
                    <div>
                      <strong>Last Updated:</strong>{" "}
                      {new Date(selected.updated_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

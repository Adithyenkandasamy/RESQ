import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import {
  createAdminAmbulance,
  listAdminAmbulances,
  updateAdminAmbulance,
  type AdminAmbulance,
} from "../../api/admin";

const STATUS_BADGE: Record<string, { classes: string; dot: string }> = {
  AVAILABLE: {
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-600",
  },
  BUSY: {
    classes: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-600",
  },
  EN_ROUTE: {
    classes: "bg-sky-50 text-sky-700 border-sky-200",
    dot: "bg-sky-600",
  },
  OUT_OF_SERVICE: {
    classes: "bg-zinc-100 text-zinc-600 border-zinc-300",
    dot: "bg-zinc-500",
  },
};

export function AdminAmbulances() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [newIdent, setNewIdent] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [createError, setCreateError] = useState("");
  const [pendingToggle, setPendingToggle] = useState<AdminAmbulance | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "ambulances", statusFilter, search],
    queryFn: () =>
      listAdminAmbulances({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
    refetchInterval: 30_000,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createAdminAmbulance({
        registration_identifier: newIdent.trim().toUpperCase(),
        contact_number: newPhone.trim() || undefined,
        operational_status: "AVAILABLE",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "ambulances"] });
      setShowCreate(false);
      setNewIdent("");
      setNewPhone("");
      setCreateError("");
    },
    onError: (err: any) => {
      setCreateError(err?.message || "Failed to register ambulance unit.");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      updateAdminAmbulance(id, { operational_status: status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin", "ambulances"] });
      setPendingToggle(null);
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Ambulances"
          subtitle="Live fleet availability, GPS freshness, and unit control"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search unit ID..."
                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 focus:border-emerald-600 focus:outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 focus:border-emerald-600 focus:outline-none"
              >
                <option value="">All statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="BUSY">Busy (Auto)</option>
                <option value="EN_ROUTE">En Route</option>
                <option value="OUT_OF_SERVICE">Out of Service</option>
              </select>
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="h-9 rounded-md bg-emerald-600 px-3.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
              >
                + Add Ambulance
              </button>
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
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-[13px]">
              <thead className="bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-4 py-3">Unit ID</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Last Coordinates</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {data.map((amb) => {
                  const style = STATUS_BADGE[amb.operational_status] ?? {
                    classes: "bg-zinc-100 text-zinc-700 border-zinc-200",
                    dot: "bg-zinc-500",
                  };
                  const canToggle =
                    amb.operational_status === "AVAILABLE" ||
                    amb.operational_status === "OUT_OF_SERVICE";
                  return (
                    <tr key={amb.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-3 font-semibold text-zinc-900">
                        {amb.registration_identifier}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.classes}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                          {amb.operational_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-600">
                        {amb.contact_number || "—"}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-zinc-600">
                        {amb.latitude != null && amb.longitude != null
                          ? `${amb.latitude.toFixed(4)}, ${amb.longitude.toFixed(4)}`
                          : "No GPS fix"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canToggle ? (
                          <button
                            type="button"
                            onClick={() => setPendingToggle(amb)}
                            className="rounded-md border border-zinc-200 px-2.5 py-1 text-[12px] font-semibold text-zinc-700 hover:bg-zinc-100"
                          >
                            {amb.operational_status === "AVAILABLE"
                              ? "Mark Out of Service"
                              : "Mark Available"}
                          </button>
                        ) : (
                          <span className="text-[11px] text-zinc-400">On active duty</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Add Ambulance Modal */}
        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4"
            >
              <h2 className="text-base font-bold text-zinc-900">Register Ambulance Unit</h2>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Registration / Call Sign
                  </label>
                  <input
                    type="text"
                    value={newIdent}
                    onChange={(e) => setNewIdent(e.target.value)}
                    placeholder="AMB-UNIT-205"
                    className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">
                    Contact Phone (optional)
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                {createError && (
                  <p className="text-xs font-medium text-red-600">{createError}</p>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreate(false);
                    setCreateError("");
                  }}
                  className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={createMutation.isPending || newIdent.trim().length < 2}
                  onClick={() => createMutation.mutate()}
                  className="rounded-md bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {createMutation.isPending ? "Saving..." : "Register Unit"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirm Status Toggle Modal */}
        {pendingToggle && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4"
            >
              <h2 className="text-base font-bold text-zinc-900">
                Update Ambulance Status
              </h2>
              <p className="text-[13px] text-zinc-600">
                Change <strong>{pendingToggle.registration_identifier}</strong> to{" "}
                <strong>
                  {pendingToggle.operational_status === "AVAILABLE"
                    ? "OUT OF SERVICE"
                    : "AVAILABLE"}
                </strong>
                ? Movement history is preserved.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingToggle(null)}
                  className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={toggleMutation.isPending}
                  onClick={() =>
                    toggleMutation.mutate({
                      id: pendingToggle.id,
                      status:
                        pendingToggle.operational_status === "AVAILABLE"
                          ? "OUT_OF_SERVICE"
                          : "AVAILABLE",
                    })
                  }
                  className="rounded-md bg-zinc-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
                >
                  {toggleMutation.isPending ? "Updating..." : "Confirm Change"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

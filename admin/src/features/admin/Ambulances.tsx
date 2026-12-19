import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import {
  approveAdminAmbulance,
  createAdminAmbulance,
  listAdminAmbulances,
  rejectAdminAmbulance,
  updateAdminAmbulance,
  type AdminAmbulance,
} from "../../api/admin";

const VERIFICATION_TABS = [
  { key: "PENDING", label: "Pending Approvals" },
  { key: "APPROVED", label: "Approved Fleet" },
  { key: "REJECTED", label: "Rejected" },
  { key: "ALL", label: "All Units" },
] as const;

const STATUS_BADGE: Record<string, { classes: string; dot: string }> = {
  AVAILABLE: { classes: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-600" },
  BUSY: { classes: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-600" },
  EN_ROUTE: { classes: "bg-sky-50 text-sky-700 border-sky-200", dot: "bg-sky-600" },
  OUT_OF_SERVICE: { classes: "bg-zinc-100 text-zinc-600 border-zinc-300", dot: "bg-zinc-500" },
};

const VERIFY_BADGE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-red-50 text-red-700 border-red-200",
};

export function AdminAmbulances() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<string>("APPROVED");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [newIdent, setNewIdent] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [createError, setCreateError] = useState("");
  const [pendingToggle, setPendingToggle] = useState<AdminAmbulance | null>(null);

  const { data = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "ambulances", statusFilter, search],
    queryFn: () =>
      listAdminAmbulances({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
    refetchInterval: 30_000,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin", "ambulances"] });

  const approveMutation = useMutation({
    mutationFn: (id: string) => approveAdminAmbulance(id),
    onSuccess: invalidate,
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => rejectAdminAmbulance(id),
    onSuccess: invalidate,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createAdminAmbulance({
        registration_identifier: newIdent.trim().toUpperCase(),
        contact_number: newPhone.trim() || undefined,
        operational_status: "AVAILABLE",
      }),
    onSuccess: () => {
      invalidate();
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
      invalidate();
      setPendingToggle(null);
    },
  });

  const pendingCount = data.filter(
    (a) => (a.verification_status ?? "APPROVED") === "PENDING"
  ).length;
  const approvedCount = data.filter(
    (a) => (a.verification_status ?? "APPROVED") === "APPROVED"
  ).length;
  const rejectedCount = data.filter(
    (a) => (a.verification_status ?? "APPROVED") === "REJECTED"
  ).length;

  const filtered = data.filter((a) => {
    const v = a.verification_status ?? "APPROVED";
    if (activeTab === "ALL") return true;
    return v === activeTab;
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="Ambulances"
          subtitle="Review pending unit applications, verify drivers, and manage live fleet"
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

        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Approving a unit verifies the vehicle only. Verify each named crew member’s identity and activate their account separately under User Management.
        </div>

        {/* Separate Verification Tabs */}
        <div
          role="tablist"
          aria-label="Ambulance verification tabs"
          className="flex flex-wrap gap-2 border-b border-zinc-200 pb-3"
        >
          {VERIFICATION_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const count =
              tab.key === "PENDING"
                ? pendingCount
                : tab.key === "APPROVED"
                ? approvedCount
                : tab.key === "REJECTED"
                ? rejectedCount
                : data.length;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[13px] font-semibold transition-colors ${
                  isActive
                    ? "bg-zinc-900 text-white"
                    : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    isActive
                      ? "bg-white/20 text-white"
                      : tab.key === "PENDING" && pendingCount > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <SkeletonCard />
        ) : isError ? (
          <ErrorState message="Failed to load ambulance fleet." onRetry={() => refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={
              activeTab === "PENDING"
                ? "No pending ambulance applications"
                : "No ambulances found"
            }
            description={
              activeTab === "PENDING"
                ? "New self-registered ambulance units will appear here for approval."
                : "No registered ambulance units match the current tab and filter."
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-[13px]">
              <thead className="bg-zinc-50 text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                <tr>
                  <th className="px-4 py-3">Unit ID</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-4 py-3">Operational Status</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Last Coordinates</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((amb) => {
                  const vStatus = amb.verification_status ?? "APPROVED";
                  const style = STATUS_BADGE[amb.operational_status] ?? {
                    classes: "bg-zinc-100 text-zinc-700 border-zinc-200",
                    dot: "bg-zinc-500",
                  };
                  const lat = amb.latitude;
                  const lng = amb.longitude;
                  const canToggle =
                    vStatus === "APPROVED" &&
                    (amb.operational_status === "AVAILABLE" ||
                      amb.operational_status === "OUT_OF_SERVICE");

                  return (
                    <tr key={amb.id} className="hover:bg-zinc-50">
                      <td className="px-4 py-3 font-semibold text-zinc-900">
                        {amb.registration_identifier}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            VERIFY_BADGE[vStatus] ?? VERIFY_BADGE.APPROVED
                          }`}
                        >
                          {vStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${style.classes}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                          {amb.operational_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-600">{amb.contact_number || "—"}</td>
                      <td className="px-4 py-3 font-mono text-[12px] text-zinc-600">
                        {lat != null && lng != null
                          ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
                          : "No GPS fix"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {vStatus === "PENDING" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={approveMutation.isPending}
                              onClick={() => approveMutation.mutate(amb.id)}
                              className="rounded-md bg-emerald-600 px-3 py-1 text-[12px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={rejectMutation.isPending}
                              onClick={() => rejectMutation.mutate(amb.id)}
                              className="rounded-md border border-red-200 px-3 py-1 text-[12px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        ) : vStatus === "REJECTED" ? (
                          <button
                            type="button"
                            disabled={approveMutation.isPending}
                            onClick={() => approveMutation.mutate(amb.id)}
                            className="rounded-md border border-emerald-200 px-3 py-1 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                          >
                            Approve
                          </button>
                        ) : canToggle ? (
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
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Register Ambulance Unit</h2>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Registration / Call Sign</label>
                  <input type="text" value={newIdent} onChange={(e) => setNewIdent(e.target.value)} placeholder="AMB-UNIT-205" className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Contact Phone (optional)</label>
                  <input type="text" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="+91 98765 43210" className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none" />
                </div>
                {createError && <p className="text-xs font-medium text-red-600">{createError}</p>}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => { setShowCreate(false); setCreateError(""); }} className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50">Cancel</button>
                <button type="button" disabled={createMutation.isPending || newIdent.trim().length < 2} onClick={() => createMutation.mutate()} className="rounded-md bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                  {createMutation.isPending ? "Saving..." : "Register Unit"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirm Status Toggle Modal */}
        {pendingToggle && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Update Ambulance Status</h2>
              <p className="text-[13px] text-zinc-600">
                Change <strong>{pendingToggle.registration_identifier}</strong> to{" "}
                <strong>{pendingToggle.operational_status === "AVAILABLE" ? "OUT OF SERVICE" : "AVAILABLE"}</strong>?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPendingToggle(null)} className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50">Cancel</button>
                <button type="button" disabled={toggleMutation.isPending} onClick={() => toggleMutation.mutate({ id: pendingToggle.id, status: pendingToggle.operational_status === "AVAILABLE" ? "OUT_OF_SERVICE" : "AVAILABLE" })} className="rounded-md bg-zinc-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50">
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

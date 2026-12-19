import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { SkeletonCard } from "../../components/Skeleton";
import {
  createAdminUser,
  deleteAdminUser,
  listAdminAmbulances,
  listAdminUsers,
  listHospitalRegistrations,
  updateAdminUser,
  type AdminUser,
} from "../../api/admin";
import { extractErrorMessage } from "../../api/client";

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
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<string>("CITIZEN");
  const [newHospitalId, setNewHospitalId] = useState<string>("");
  const [newAmbulanceId, setNewAmbulanceId] = useState<string>("");

  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [editEmail, setEditEmail] = useState("");
  const [editRole, setEditRole] = useState<string>("CITIZEN");
  const [editPassword, setEditPassword] = useState("");
  const [editHospitalId, setEditHospitalId] = useState<string>("");
  const [editAmbulanceId, setEditAmbulanceId] = useState<string>("");

  const [pendingToggle, setPendingToggle] = useState<AdminUser | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdminUser | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "users", activeTab],
    queryFn: () => listAdminUsers({ role: activeTab }),
  });

  const { data: ambulances = [] } = useQuery({
    queryKey: ["admin", "ambulances", "select"],
    queryFn: () => listAdminAmbulances(),
  });

  const { data: hospitalRegs = [] } = useQuery({
    queryKey: ["admin", "hospitals", "select"],
    queryFn: () => listHospitalRegistrations(),
  });

  const invalidateUsers = () =>
    queryClient.invalidateQueries({ queryKey: ["admin", "users"] });

  const createMutation = useMutation({
    mutationFn: () =>
      createAdminUser({
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
        is_active: true,
        hospital_id:
          newRole === "HOSPITAL_STAFF" && newHospitalId ? newHospitalId : null,
        ambulance_id:
          newRole === "AMBULANCE_CREW" && newAmbulanceId ? newAmbulanceId : null,
      }),
    onSuccess: () => {
      invalidateUsers();
      setShowCreate(false);
      setNewEmail("");
      setNewPassword("");
      setNewHospitalId("");
      setNewAmbulanceId("");
      setErrorBanner(null);
    },
    onError: (err) => setErrorBanner(extractErrorMessage(err)),
  });

  const editMutation = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error("No user selected");
      return updateAdminUser(editing.id, {
        email: editEmail.trim() || undefined,
        role: editRole,
        password: editPassword.trim() || undefined,
        hospital_id:
          editRole === "HOSPITAL_STAFF" && editHospitalId ? editHospitalId : undefined,
        ambulance_id:
          editRole === "AMBULANCE_CREW" && editAmbulanceId ? editAmbulanceId : undefined,
      });
    },
    onSuccess: () => {
      invalidateUsers();
      setEditing(null);
      setEditPassword("");
      setErrorBanner(null);
    },
    onError: (err) => setErrorBanner(extractErrorMessage(err)),
  });

  const toggleActive = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) =>
      updateAdminUser(id, { is_active }),
    onSuccess: () => {
      invalidateUsers();
      setPendingToggle(null);
      setErrorBanner(null);
    },
    onError: (err) => setErrorBanner(extractErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAdminUser(id),
    onSuccess: () => {
      invalidateUsers();
      setPendingDelete(null);
      setErrorBanner(null);
    },
    onError: (err) => {
      setPendingDelete(null);
      setErrorBanner(extractErrorMessage(err));
    },
  });

  const openCreateModal = () => {
    setNewRole(activeTab);
    setNewEmail("");
    setNewPassword("");
    setNewHospitalId("");
    setNewAmbulanceId("");
    setErrorBanner(null);
    setShowCreate(true);
  };

  const openEditModal = (u: AdminUser) => {
    setEditing(u);
    setEditEmail(u.email);
    setEditRole(u.role);
    setEditPassword("");
    setEditHospitalId(u.hospital_id || "");
    setEditAmbulanceId(u.ambulance_id || "");
    setErrorBanner(null);
  };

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
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by email..."
                className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-[13px] text-zinc-900 focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={openCreateModal}
                className="h-9 rounded-md bg-emerald-600 px-3.5 text-[13px] font-semibold text-white hover:bg-emerald-700"
              >
                + Add User
              </button>
            </div>
          }
        />

        {errorBanner && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs font-bold underline"
            >
              Dismiss
            </button>
          </div>
        )}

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
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 font-medium text-zinc-900">{u.email}</td>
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
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="rounded-md border border-zinc-200 px-2.5 py-1 text-[12px] font-semibold text-zinc-800 hover:bg-zinc-100"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingToggle(u)}
                          className={`rounded-md border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                            u.is_active
                              ? "border-amber-200 text-amber-700 hover:bg-amber-50"
                              : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          {u.is_active ? "Deactivate" : "Activate"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(u)}
                          className="rounded-md border border-red-200 px-2.5 py-1 text-[12px] font-semibold text-red-700 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {showCreate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Create New User</h2>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Email Address</label>
                  <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="user@example.com" className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Password (min 8 chars)</label>
                  <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Strong password" className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Role</label>
                  <select value={newRole} onChange={(e) => setNewRole(e.target.value)} className="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-[13px] focus:border-emerald-600 focus:outline-none">
                    {ROLE_TABS.map((tab) => (
                      <option key={tab.key} value={tab.key}>{tab.label} ({tab.key})</option>
                    ))}
                  </select>
                </div>
                {newRole === "AMBULANCE_CREW" && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">Assign Ambulance Unit</label>
                    <select value={newAmbulanceId} onChange={(e) => setNewAmbulanceId(e.target.value)} className="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-[13px] focus:border-emerald-600 focus:outline-none">
                      <option value="">Select ambulance (optional)</option>
                      {ambulances.map((a) => (
                        <option key={a.id} value={a.id}>{a.registration_identifier} ({a.operational_status})</option>
                      ))}
                    </select>
                  </div>
                )}
                {newRole === "HOSPITAL_STAFF" && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">Assign Hospital</label>
                    <select value={newHospitalId} onChange={(e) => setNewHospitalId(e.target.value)} className="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-[13px] focus:border-emerald-600 focus:outline-none">
                      <option value="">Select hospital (optional)</option>
                      {hospitalRegs.map((reg) => (
                        <option key={reg.hospital.id} value={reg.hospital.id}>{reg.hospital.name} ({reg.hospital.status})</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50">Cancel</button>
                <button type="button" disabled={createMutation.isPending || !newEmail.trim() || newPassword.length < 8} onClick={() => createMutation.mutate()} className="rounded-md bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                  {createMutation.isPending ? "Creating..." : "Create User"}
                </button>
              </div>
            </div>
          </div>
        )}

        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4">
              <h2 className="text-base font-bold text-zinc-900">Update User</h2>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Email Address</label>
                  <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">Role</label>
                  <select value={editRole} onChange={(e) => setEditRole(e.target.value)} className="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-[13px] focus:border-emerald-600 focus:outline-none">
                    {ROLE_TABS.map((tab) => (
                      <option key={tab.key} value={tab.key}>{tab.label} ({tab.key})</option>
                    ))}
                  </select>
                </div>
                {editRole === "AMBULANCE_CREW" && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">Assign Ambulance Unit</label>
                    <select value={editAmbulanceId} onChange={(e) => setEditAmbulanceId(e.target.value)} className="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-[13px] focus:border-emerald-600 focus:outline-none">
                      <option value="">Unassigned</option>
                      {ambulances.map((a) => (
                        <option key={a.id} value={a.id}>{a.registration_identifier} ({a.operational_status})</option>
                      ))}
                    </select>
                  </div>
                )}
                {editRole === "HOSPITAL_STAFF" && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 mb-1">Assign Hospital</label>
                    <select value={editHospitalId} onChange={(e) => setEditHospitalId(e.target.value)} className="h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-[13px] focus:border-emerald-600 focus:outline-none">
                      <option value="">Unassigned</option>
                      {hospitalRegs.map((reg) => (
                        <option key={reg.hospital.id} value={reg.hospital.id}>{reg.hospital.name} ({reg.hospital.status})</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 mb-1">New Password (optional)</label>
                  <input type="password" value={editPassword} onChange={(e) => setEditPassword(e.target.value)} placeholder="Leave blank to keep current" className="h-9 w-full rounded-md border border-zinc-300 px-3 text-[13px] focus:border-emerald-600 focus:outline-none" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50">Cancel</button>
                <button type="button" disabled={editMutation.isPending || !editEmail.trim() || (editPassword.length > 0 && editPassword.length < 8)} onClick={() => editMutation.mutate()} className="rounded-md bg-zinc-900 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-50">
                  {editMutation.isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}

        {pendingToggle && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl space-y-4">
              <h2 className="text-base font-bold text-zinc-900">{pendingToggle.is_active ? "Deactivate Account" : "Activate Account"}</h2>
              <p className="text-[13px] text-zinc-600">
                Change status for <strong>{pendingToggle.email}</strong> to <strong>{pendingToggle.is_active ? "INACTIVE" : "ACTIVE"}</strong>.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPendingToggle(null)} className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50">Cancel</button>
                <button type="button" disabled={toggleActive.isPending} onClick={() => toggleActive.mutate({ id: pendingToggle.id, is_active: !pendingToggle.is_active })} className={`rounded-md px-3.5 py-2 text-[13px] font-semibold text-white disabled:opacity-50 ${pendingToggle.is_active ? "bg-amber-600 hover:bg-amber-700" : "bg-emerald-600 hover:bg-emerald-700"}`}>
                  {toggleActive.isPending ? "Saving..." : "Confirm"}
                </button>
              </div>
            </div>
          </div>
        )}

        {pendingDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 shadow-xl space-y-4">
              <h2 className="text-base font-bold text-red-700">Delete Account</h2>
              <p className="text-[13px] text-zinc-600">
                Permanently delete <strong>{pendingDelete.email}</strong> ({pendingDelete.role})? If linked to historical emergencies, deletion is blocked and you can deactivate instead.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPendingDelete(null)} className="rounded-md border border-zinc-200 px-3.5 py-2 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50">Cancel</button>
                <button type="button" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate(pendingDelete.id)} className="rounded-md bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                  {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

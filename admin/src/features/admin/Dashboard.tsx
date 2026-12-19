/**
 * Admin Dashboard — /admin/dashboard
 *
 * Real-time hospital & dispatch command center backed by live API endpoints:
 * - GET /api/v1/admin/dashboard
 * - GET /api/v1/admin/emergencies
 * - GET /api/v1/admin/ambulances
 * - GET /api/v1/admin/hospital-registrations?status=PENDING
 */

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { StatusBadge } from "../../components/StatusBadge";
import { Skeleton } from "../../components/Skeleton";
import { ErrorState } from "../../components/ErrorState";
import {
  getAdminDashboard,
  listAdminAmbulances,
  listAdminEmergencies,
  listHospitalRegistrations,
} from "../../api/admin";
import { extractErrorMessage } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { useToast } from "../../components/Toast";
import {
  createHospitalSocket,
  type SocketConnectionState,
} from "../../lib/socket";
import type { AdminDashboardResponse, EmergencyStatus } from "../../api/types";

const STATUS_ORDER: EmergencyStatus[] = [
  "CREATED",
  "ASSESSMENT_IN_PROGRESS",
  "SEARCHING_HOSPITAL",
  "ACCEPTANCE_PENDING",
  "HOSPITAL_CONFIRMED",
  "TRANSPORTING",
  "ARRIVED",
  "HANDOVER_COMPLETED",
  "CANCELLED",
  "ESCALATION_REQUIRED",
];

const STATUS_BAR_COLORS: Record<string, string> = {
  CREATED: "bg-sky-500",
  ASSESSMENT_IN_PROGRESS: "bg-indigo-500",
  SEARCHING_HOSPITAL: "bg-blue-500",
  ACCEPTANCE_PENDING: "bg-amber-500",
  HOSPITAL_CONFIRMED: "bg-emerald-500",
  TRANSPORTING: "bg-cyan-600",
  ARRIVED: "bg-teal-600",
  HANDOVER_COMPLETED: "bg-slate-400",
  CANCELLED: "bg-rose-400",
  ESCALATION_REQUIRED: "bg-red-600",
};

export function AdminDashboard() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { addToast } = useToast();
  const [socketState, setSocketState] = useState<SocketConnectionState>("connecting");

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    const socket = createHospitalSocket({
      user,
      queryClient,
      addToast,
      onStateChange: setSocketState,
    });
    return () => {
      socket?.disconnect();
    };
  }, [user, queryClient, addToast]);

  const pollInterval = socketState === "connected" ? 30_000 : 12_000;

  const dashboardQuery = useQuery<AdminDashboardResponse>({
    queryKey: ["admin", "dashboard"],
    queryFn: getAdminDashboard,
    refetchInterval: pollInterval,
  });

  const emergenciesQuery = useQuery({
    queryKey: ["admin", "emergencies", "recent"],
    queryFn: () => listAdminEmergencies({ limit: 8 }),
    refetchInterval: pollInterval,
  });

  const ambulancesQuery = useQuery({
    queryKey: ["admin", "ambulances", "summary"],
    queryFn: () => listAdminAmbulances(),
    refetchInterval: pollInterval,
  });

  const pendingHospitalsQuery = useQuery({
    queryKey: ["admin", "hospital-registrations", "PENDING"],
    queryFn: () => listHospitalRegistrations({ status: "PENDING" }),
    refetchInterval: pollInterval,
  });

  const data = dashboardQuery.data;
  const isLoading = dashboardQuery.isLoading;
  const isError = dashboardQuery.isError;
  const error = dashboardQuery.error;

  const pendingHospitalCount = pendingHospitalsQuery.data?.length ?? 0;
  const pendingAmbulanceCount =
    ambulancesQuery.data?.filter((a) => a.verification_status === "PENDING").length ?? 0;

  const fleetReadinessPct =
    data && data.total_ambulances > 0
      ? Math.round((data.available_ambulances / data.total_ambulances) * 100)
      : 0;

  const totalEmergencies = data
    ? Object.values(data.emergencies_by_status).reduce((acc, n) => acc + n, 0)
    : 0;

  const lastUpdated = dashboardQuery.dataUpdatedAt
    ? new Date(dashboardQuery.dataUpdatedAt).toLocaleTimeString()
    : null;

  const handleRefreshAll = () => {
    dashboardQuery.refetch();
    emergenciesQuery.refetch();
    ambulancesQuery.refetch();
    pendingHospitalsQuery.refetch();
  };

  const isLive = socketState === "connected";

  return (
    <AppShell pageTitle="Admin Dashboard">
      <div className="space-y-6">
        <PageHeader
          title="Command Center"
          subtitle="Hospital intake status, ambulance availability, and emergency operations. Hospital status is reported by each facility."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              {lastUpdated && (
                <span className="text-[11px] font-medium text-navy-secondary">
                  Updated {lastUpdated}
                </span>
              )}
              <div className="flex items-center gap-1.5 rounded-full border border-outline-variant bg-white px-2.5 py-1 text-xs font-medium shadow-2xs">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isLive ? "bg-[#16A34A] animate-pulse" : "bg-[#D97706]"
                  }`}
                />
                <span className="text-navy text-[11px] font-semibold">
                  {isLive ? "Connected updates" : "Polling updates"}
                </span>
              </div>
              <button
                type="button"
                onClick={handleRefreshAll}
                className="flex items-center gap-2 rounded-md border border-outline-variant bg-white px-3 py-1.5 text-xs font-semibold text-navy hover:bg-surface-container transition-colors shadow-2xs"
              >
                Refresh
              </button>
            </div>
          }
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: "Total Hospitals",
              hint: "Registered network facilities",
              value: data?.total_hospitals,
              to: "/admin/hospitals",
              accent: "border-t-[#006599]",
            },
            {
              label: "Total Ambulances",
              hint: "Fleet inventory",
              value: data?.total_ambulances,
              to: "/admin/ambulances",
              accent: "border-t-sky-500",
            },
            {
              label: "Available Fleet",
              hint: `${fleetReadinessPct}% ready for dispatch`,
              value: data?.available_ambulances,
              to: "/admin/ambulances",
              accent: "border-t-[#16A34A]",
              progress: fleetReadinessPct,
            },
            {
              label: "Active Emergencies",
              hint: "Non-terminal incidents",
              value: data?.active_emergencies,
              to: "/admin/emergencies",
              accent:
                data && data.active_emergencies > 0
                  ? "border-t-[#DC2626]"
                  : "border-t-slate-300",
            },
            {
              label: "Active Users",
              hint: "Accounts with access",
              value: data?.total_users,
              to: "/admin/users",
              accent: "border-t-indigo-500",
            },
          ].map((metric) => (
            <Link
              key={metric.label}
              to={metric.to}
              className={`group rounded-lg border border-outline-variant border-t-4 ${metric.accent} bg-white p-4 shadow-2xs transition-all hover:shadow-sm`}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-secondary">
                {metric.label}
              </p>
              {isLoading ? (
                <Skeleton className="h-8 w-16 mt-2" />
              ) : (
                <p className="text-3xl font-bold text-navy mt-1.5 tabular-nums">
                  {metric.value ?? "—"}
                </p>
              )}
              <p className="text-[11px] text-navy-secondary mt-1.5 group-hover:text-primary transition-colors">
                {metric.hint}
              </p>
              {typeof metric.progress === "number" && !isLoading && (
                <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#16A34A] transition-all"
                    style={{ width: `${metric.progress}%` }}
                  />
                </div>
              )}
            </Link>
          ))}
        </div>

        {/* Pending Approvals Row */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex items-center justify-between rounded-lg border border-outline-variant bg-white px-5 py-4 shadow-2xs">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-secondary">
                Pending Hospital Approvals
              </p>
              <div className="mt-1 flex items-center gap-2.5">
                <span className="text-2xl font-bold text-navy tabular-nums">
                  {pendingHospitalsQuery.isLoading ? "…" : pendingHospitalCount}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    pendingHospitalCount > 0
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {pendingHospitalCount > 0 ? "Needs review" : "All clear"}
                </span>
              </div>
            </div>
            <Link
              to="/admin/hospitals"
              className="rounded-md border border-outline-variant bg-surface-low px-3.5 py-2 text-xs font-semibold text-navy hover:bg-surface-container transition-colors"
            >
              Review Hospitals &rarr;
            </Link>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-outline-variant bg-white px-5 py-4 shadow-2xs">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-navy-secondary">
                Pending Ambulance Verifications
              </p>
              <div className="mt-1 flex items-center gap-2.5">
                <span className="text-2xl font-bold text-navy tabular-nums">
                  {ambulancesQuery.isLoading ? "…" : pendingAmbulanceCount}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    pendingAmbulanceCount > 0
                      ? "bg-amber-50 text-amber-700 border border-amber-200"
                      : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  }`}
                >
                  {pendingAmbulanceCount > 0 ? "Needs review" : "All verified"}
                </span>
              </div>
            </div>
            <Link
              to="/admin/ambulances"
              className="rounded-md border border-outline-variant bg-surface-low px-3.5 py-2 text-xs font-semibold text-navy hover:bg-surface-container transition-colors"
            >
              Verify Fleet &rarr;
            </Link>
          </div>
        </div>

        {/* Main 2-Column Live Operations View */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Recent Incidents Feed */}
          <div className="lg:col-span-7 rounded-lg border border-outline-variant bg-white shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-outline-variant flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-navy">Recent Incidents</h2>
                <p className="text-xs text-navy-secondary">
                  Latest emergency cases reported across the network.
                </p>
              </div>
              <Link
                to="/admin/emergencies"
                className="text-xs font-semibold text-primary hover:underline"
              >
                View all &rarr;
              </Link>
            </div>

            {emergenciesQuery.isLoading ? (
              <div className="p-5 space-y-3">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : emergenciesQuery.isError ? (
              <div className="p-5">
                <ErrorState
                  title="Unable to load recent incidents"
                  message={extractErrorMessage(emergenciesQuery.error)}
                  onRetry={() => emergenciesQuery.refetch()}
                />
              </div>
            ) : !emergenciesQuery.data || emergenciesQuery.data.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-navy-secondary">No incidents recorded yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-outline-variant bg-surface-low text-navy-secondary">
                      <th className="py-2.5 px-4 font-semibold uppercase tracking-wide">Case</th>
                      <th className="py-2.5 px-4 font-semibold uppercase tracking-wide">Type</th>
                      <th className="py-2.5 px-4 font-semibold uppercase tracking-wide">Status</th>
                      <th className="py-2.5 px-4 font-semibold uppercase tracking-wide text-right">
                        Reported
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {emergenciesQuery.data.map((em) => (
                      <tr key={em.id} className="hover:bg-surface-low/70 transition-colors">
                        <td className="py-3 px-4 font-mono text-[11px] font-semibold text-navy">
                          {em.id.slice(0, 8).toUpperCase()}
                        </td>
                        <td className="py-3 px-4 font-medium text-navy">
                          {em.incident_type}
                        </td>
                        <td className="py-3 px-4">
                          <StatusBadge type="emergency" status={em.status} />
                        </td>
                        <td className="py-3 px-4 text-right text-navy-secondary whitespace-nowrap">
                          {new Date(em.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right: Status Distribution Bars */}
          <div className="lg:col-span-5 rounded-lg border border-outline-variant bg-white shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-outline-variant flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-navy">Emergencies by Status</h2>
                <p className="text-xs text-navy-secondary">
                  {totalEmergencies} total incidents tracked.
                </p>
              </div>
            </div>

            {isLoading ? (
              <div className="p-5 space-y-3">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : isError ? (
              <div className="p-5">
                <ErrorState
                  title="Failed to load dashboard metrics"
                  message={extractErrorMessage(error)}
                  onRetry={() => dashboardQuery.refetch()}
                />
              </div>
            ) : !data || totalEmergencies === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-navy-secondary">No emergencies recorded yet.</p>
              </div>
            ) : (
              <div className="p-5 space-y-4">
                {STATUS_ORDER.filter(
                  (s) => data.emergencies_by_status[s] && data.emergencies_by_status[s] > 0
                ).map((s) => {
                  const count = data.emergencies_by_status[s] ?? 0;
                  const pct =
                    totalEmergencies > 0 ? Math.round((count / totalEmergencies) * 100) : 0;
                  return (
                    <div key={s} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge type="emergency" status={s} />
                        <span className="text-xs font-bold text-navy tabular-nums">
                          {count}{" "}
                          <span className="font-normal text-navy-secondary">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            STATUS_BAR_COLORS[s] ?? "bg-primary"
                          }`}
                          style={{ width: `${Math.max(pct, 4)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

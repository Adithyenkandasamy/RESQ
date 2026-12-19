import React from "react";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { apiGet } from "../../api/client";

interface HealthResponse {
  status?: string;
  database?: string;
  [key: string]: unknown;
}

export function AdminSystemHealth() {
  const liveQuery = useQuery({
    queryKey: ["health", "live"],
    queryFn: () => apiGet<HealthResponse>("/health/live"),
    refetchInterval: 15_000,
    retry: false,
  });

  const readyQuery = useQuery({
    queryKey: ["health", "ready"],
    queryFn: () => apiGet<HealthResponse>("/health/ready"),
    refetchInterval: 15_000,
    retry: false,
  });

  const services = [
    {
      name: "Backend API Server",
      endpoint: "GET /health/live",
      ok: liveQuery.isSuccess,
      loading: liveQuery.isLoading,
      detail: liveQuery.isSuccess
        ? "FastAPI + Socket.IO ASGI server responding normally."
        : "Unable to reach backend server.",
    },
    {
      name: "PostgreSQL Database",
      endpoint: "GET /health/ready",
      ok: readyQuery.isSuccess,
      loading: readyQuery.isLoading,
      detail: readyQuery.isSuccess
        ? `Ready (${String(readyQuery.data?.status ?? "ok")})`
        : "Database readiness check failed or unavailable.",
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        <PageHeader
          title="System Health & Settings"
          subtitle="Live backend connectivity, database readiness, and operational checks"
          actions={
            <button
              type="button"
              onClick={() => {
                liveQuery.refetch();
                readyQuery.refetch();
              }}
              className="h-9 rounded-md border border-zinc-200 bg-white px-3 text-[13px] font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Run Health Check
            </button>
          }
        />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {services.map((svc) => (
            <div
              key={svc.name}
              className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-zinc-900">{svc.name}</h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                    svc.loading
                      ? "border-amber-200 bg-amber-50 text-amber-700"
                      : svc.ok
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-red-200 bg-red-50 text-red-700"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      svc.loading
                        ? "bg-amber-500"
                        : svc.ok
                        ? "bg-emerald-600"
                        : "bg-red-600"
                    }`}
                  />
                  {svc.loading ? "CHECKING" : svc.ok ? "OPERATIONAL" : "DEGRADED"}
                </span>
              </div>
              <p className="font-mono text-[11px] text-zinc-500">{svc.endpoint}</p>
              <p className="text-[13px] text-zinc-600">{svc.detail}</p>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-5 text-[13px] text-zinc-700 space-y-1">
          <h3 className="font-bold text-zinc-900">Architecture Status</h3>
          <p>
            Single shared FastAPI + PostgreSQL + Socket.IO backend serving the Hospital Web Portal,
            Admin Command Center, Ambulance Driver app, and Common People app.
          </p>
          <p className="text-xs text-zinc-500">
            All sensitive actions are permission-checked on the backend and recorded in the
            immutable audit history log.
          </p>
        </div>
      </div>
    </AppShell>
  );
}

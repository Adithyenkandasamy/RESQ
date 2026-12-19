import React from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

import { queryClient } from "../lib/queryClient";
import { AuthProvider } from "../auth/AuthContext";
import { ToastProvider } from "../components/Toast";
import { RoleGuard } from "../auth/RoleGuard";

// Public pages
import { LoginPage } from "./LoginPage";
import { ForbiddenPage, NotFoundPage } from "./ErrorPages";

// Admin feature views
import {
  AdminDashboard,
  AdminHospitals,
  AdminAmbulances,
  AdminUsers,
  AdminEmergencies,
  AdminAuditHistory,
  AdminSystemHealth,
} from "../features/admin/index";

export function AppRouter() {
  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              {/* Public */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/403" element={<ForbiddenPage />} />

              {/* ── Admin ─────────────────────────────────────────────── */}
              <Route
                path="/admin"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <Navigate to="/admin/dashboard" replace />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/dashboard"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <AdminDashboard />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/hospitals"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <AdminHospitals />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/ambulances"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <AdminAmbulances />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <AdminUsers />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/emergencies"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <AdminEmergencies />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/audit-history"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <AdminAuditHistory />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin/system-health"
                element={
                  <RoleGuard allowedRoles={["ADMIN"]}>
                    <AdminSystemHealth />
                  </RoleGuard>
                }
              />

              {/* Root redirect */}
              <Route path="/" element={<Navigate to="/login" replace />} />

              {/* 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </ToastProvider>
        </AuthProvider>
        <ReactQueryDevtools initialIsOpen={false} />
      </QueryClientProvider>
    </BrowserRouter>
  );
}

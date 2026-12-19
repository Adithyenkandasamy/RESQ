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
import { RegisterPage } from "./RegisterPage";
import { ForbiddenPage, NotFoundPage } from "./ErrorPages";

// Hospital feature views
import {
  HospitalDashboard,
  HospitalCaseList,
  HospitalCaseDetail,
  HospitalProfile,
} from "../features/hospital/index";

export function AppRouter() {
  return (
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              {/* Public */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/403" element={<ForbiddenPage />} />

              {/* ── Hospital ──────────────────────────────────────────── */}
              <Route
                path="/hospital"
                element={
                  <RoleGuard allowedRoles={["HOSPITAL_STAFF", "ADMIN"]}>
                    <Navigate to="/hospital/dashboard" replace />
                  </RoleGuard>
                }
              />
              <Route
                path="/hospital/dashboard"
                element={
                  <RoleGuard allowedRoles={["HOSPITAL_STAFF", "ADMIN"]}>
                    <HospitalDashboard />
                  </RoleGuard>
                }
              />
              <Route
                path="/hospital/cases"
                element={
                  <RoleGuard allowedRoles={["HOSPITAL_STAFF", "ADMIN"]}>
                    <HospitalCaseList />
                  </RoleGuard>
                }
              />
              <Route
                path="/hospital/cases/:id"
                element={
                  <RoleGuard allowedRoles={["HOSPITAL_STAFF", "ADMIN"]}>
                    <HospitalCaseDetail />
                  </RoleGuard>
                }
              />
              <Route
                path="/hospital/profile"
                element={
                  <RoleGuard allowedRoles={["HOSPITAL_STAFF", "ADMIN"]}>
                    <HospitalProfile />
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

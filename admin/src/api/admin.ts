import { apiDelete, apiGet, apiPatch, apiPost } from "./client";
import type {
  AdminDashboardResponse,
  HospitalRegistrationDecision,
  HospitalRegistrationResponse,
  HospitalStatus,
} from "./types";

export interface AdminAmbulance {
  id: string;
  registration_identifier: string;
  contact_number: string | null;
  operational_status: string;
  verification_status: string;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  updated_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  role: string;
  is_active: boolean;
  hospital_id: string | null;
  ambulance_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminEmergencySummary {
  id: string;
  incident_type: string;
  status: string;
  assigned_ambulance_id: string | null;
  confirmed_hospital_id: string | null;
  incident_latitude: number | null;
  incident_longitude: number | null;
  created_at: string;
  updated_at: string;
}

export function getAdminDashboard(): Promise<AdminDashboardResponse> {
  return apiGet<AdminDashboardResponse>("/api/v1/admin/dashboard");
}

export function listHospitalRegistrations(
  params?: { status?: HospitalStatus }
): Promise<HospitalRegistrationResponse[]> {
  return apiGet<HospitalRegistrationResponse[]>("/api/v1/admin/hospital-registrations", {
    params,
  });
}

export function approveHospitalRegistration(
  hospitalId: string
): Promise<HospitalRegistrationResponse> {
  return apiPost<HospitalRegistrationResponse>(
    `/api/v1/admin/hospital-registrations/${hospitalId}/approve`
  );
}

export function rejectHospitalRegistration(
  hospitalId: string,
  payload?: HospitalRegistrationDecision
): Promise<HospitalRegistrationResponse> {
  return apiPost<HospitalRegistrationResponse>(
    `/api/v1/admin/hospital-registrations/${hospitalId}/reject`,
    payload
  );
}

export function listAdminAmbulances(params?: {
  status?: string;
  search?: string;
}): Promise<AdminAmbulance[]> {
  return apiGet<AdminAmbulance[]>("/api/v1/admin/ambulances", { params });
}

export function createAdminAmbulance(payload: {
  registration_identifier: string;
  contact_number?: string;
  operational_status?: string;
}): Promise<AdminAmbulance> {
  return apiPost<AdminAmbulance>("/api/v1/admin/ambulances", payload);
}

export function updateAdminAmbulance(
  ambulanceId: string,
  payload: { operational_status?: string; contact_number?: string }
): Promise<AdminAmbulance> {
  return apiPatch<AdminAmbulance>(`/api/v1/admin/ambulances/${ambulanceId}`, payload);
}

export function approveAdminAmbulance(ambulanceId: string): Promise<AdminAmbulance> {
  return apiPost<AdminAmbulance>(`/api/v1/admin/ambulances/${ambulanceId}/approve`);
}

export function rejectAdminAmbulance(ambulanceId: string): Promise<AdminAmbulance> {
  return apiPost<AdminAmbulance>(`/api/v1/admin/ambulances/${ambulanceId}/reject`);
}

export function listAdminUsers(params?: {
  role?: string;
  is_active?: boolean;
}): Promise<AdminUser[]> {
  return apiGet<AdminUser[]>("/api/v1/admin/users", { params });
}

export function createAdminUser(payload: {
  email: string;
  password: string;
  role: string;
  is_active?: boolean;
  hospital_id?: string | null;
  ambulance_id?: string | null;
}): Promise<AdminUser> {
  return apiPost<AdminUser>("/api/v1/admin/users", payload);
}

export function updateAdminUser(
  userId: string,
  payload: {
    email?: string;
    password?: string;
    is_active?: boolean;
    role?: string;
    hospital_id?: string | null;
    ambulance_id?: string | null;
  }
): Promise<AdminUser> {
  return apiPatch<AdminUser>(`/api/v1/admin/users/${userId}`, payload);
}

export function deleteAdminUser(userId: string): Promise<void> {
  return apiDelete<void>(`/api/v1/admin/users/${userId}`);
}

export interface AdminAuditEvent {
  id: string;
  emergency_id: string;
  actor_user_id: string | null;
  event_type: string;
  previous_status: string | null;
  new_status: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export function listAdminEmergencies(params?: {
  status?: string;
  limit?: number;
}): Promise<AdminEmergencySummary[]> {
  return apiGet<AdminEmergencySummary[]>("/api/v1/admin/emergencies", { params });
}

export function listAdminAuditHistory(params?: {
  event_type?: string;
  limit?: number;
}): Promise<AdminAuditEvent[]> {
  return apiGet<AdminAuditEvent[]>("/api/v1/admin/audit-history", { params });
}
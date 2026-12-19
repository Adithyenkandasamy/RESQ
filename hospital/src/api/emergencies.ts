import { apiGet } from "./client";
import type {
  EmergencyResponse,
  EmergencyHistoryResponse,
  PaginatedResponse,
} from "./types";

const BASE = "/api/v1/emergencies";

export function listEmergencies(params?: {
  page?: number;
  page_size?: number;
  status?: string;
}): Promise<PaginatedResponse<EmergencyResponse>> {
  return apiGet<PaginatedResponse<EmergencyResponse>>(BASE, { params });
}

export function getEmergency(id: string): Promise<EmergencyResponse> {
  return apiGet<EmergencyResponse>(`${BASE}/${id}`);
}

export interface EmergencyTrackingResponse {
  emergency_id: string;
  incident_type: string;
  status: string;
  incident_latitude: number | null;
  incident_longitude: number | null;
  assigned_ambulance: {
    id: string;
    registration_identifier: string;
    operational_status: string;
    latitude: number | null;
    longitude: number | null;
    location_updated_at: string | null;
    distance_km: number | null;
  } | null;
  confirmed_hospital_id: string | null;
  updated_at: string;
}

export function getEmergencyHistory(id: string): Promise<EmergencyHistoryResponse[]> {
  return apiGet<EmergencyHistoryResponse[]>(`${BASE}/${id}/history`);
}

export function getEmergencyTracking(id: string): Promise<EmergencyTrackingResponse> {
  return apiGet<EmergencyTrackingResponse>(`${BASE}/${id}/tracking`);
}

import { apiRequest } from './client';

export interface CitizenUser {
  id: string;
  email: string;
  role: string;
  is_active: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface EmergencyCreated {
  id: string;
  incident_type: string;
  status: string;
  incident_latitude: number | null;
  incident_longitude: number | null;
}

export interface TrackingResponse {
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

export const CitizenApi = {
  register(email: string, password: string): Promise<CitizenUser> {
    return apiRequest<CitizenUser>('/auth/register-citizen', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
  },

  login(email: string, password: string): Promise<TokenResponse> {
    return apiRequest<TokenResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
  },

  me(): Promise<CitizenUser> {
    return apiRequest<CitizenUser>('/auth/me');
  },

  createEmergency(payload: {
    incident_type: string;
    incident_description?: string;
    incident_latitude: number;
    incident_longitude: number;
    patient_info?: Record<string, unknown>;
  }): Promise<EmergencyCreated> {
    return apiRequest<EmergencyCreated>('/emergencies', {
      method: 'POST',
      body: payload,
    });
  },

  getTracking(emergencyId: string): Promise<TrackingResponse> {
    return apiRequest<TrackingResponse>(`/emergencies/${emergencyId}/tracking`);
  },

  uploadImage(
    emergencyId: string,
    imageUrl: string
  ): Promise<{ emergency_id: string; total_images: number; images: string[] }> {
    return apiRequest(`/emergencies/${emergencyId}/images`, {
      method: 'POST',
      body: { image_url: imageUrl },
    });
  },

  updatePatientInfo(
    emergencyId: string,
    patientInfo: Record<string, unknown>
  ): Promise<unknown> {
    return apiRequest(`/emergencies/${emergencyId}/patient`, {
      method: 'PATCH',
      body: { patient_info: patientInfo },
    });
  },
};

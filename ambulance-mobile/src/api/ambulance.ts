import { apiClient } from './client';
import { Ambulance, AmbulanceStatus } from '../types/ambulance';

export interface NearbyHospitalCandidate {
  hospital_id: string;
  name: string;
  address: string;
  contact_phone: string;
  distance_km: number;
  eta_minutes: number;
  composite_score: number;
  availability_status: string;
  matched_capabilities: string[];
  reported_availability: Record<string, unknown>;
  explanation: string;
}

export interface NearbyHospitalsResponse {
  origin: { latitude: number; longitude: number };
  incident_type: string;
  within_2_5_km: NearbyHospitalCandidate[];
  within_5_km: NearbyHospitalCandidate[];
  within_10_km: NearbyHospitalCandidate[];
  total_found: number;
}

export interface MediaUploadSignature {
  cloud_name: string;
  api_key: string;
  timestamp: number;
  folder: string;
  signature: string;
  max_bytes: number;
  allowed_formats: string[];
}

export interface DispatchAcceptResponse {
  emergency_id: string;
  incident_type: string;
  incident_description: string | null;
  patient_info: Record<string, unknown>;
  incident_latitude: number | null;
  incident_longitude: number | null;
  status: string;
  assigned_ambulance_id: string;
  ambulance_identifier: string;
}

export const AmbulanceApi = {
  async getCurrentAmbulance(): Promise<Ambulance> {
    return apiClient<Ambulance>('/ambulances/me', {
      method: 'GET',
    });
  },

  async updateAvailability(status: AmbulanceStatus): Promise<Ambulance> {
    return apiClient<Ambulance>('/ambulances/me/availability', {
      method: 'PATCH',
      body: { operational_status: status },
    });
  },

  async updateLocation(latitude: number, longitude: number): Promise<Ambulance> {
    return apiClient<Ambulance>('/ambulances/me/location', {
      method: 'PATCH',
      body: {
        latitude,
        longitude,
        timestamp: new Date().toISOString(),
      },
    });
  },

  async getNearbyHospitals(
    lat: number,
    lng: number,
    incidentType = 'EMERGENCY'
  ): Promise<NearbyHospitalsResponse> {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      incident_type: incidentType,
    });
    return apiClient<NearbyHospitalsResponse>(`/hospitals/nearby?${params.toString()}`, {
      method: 'GET',
    });
  },

  async getMediaUploadSignature(emergencyId: string): Promise<MediaUploadSignature> {
    return apiClient<MediaUploadSignature>(
      `/emergencies/${emergencyId}/media/upload-signature`,
      { method: 'GET' }
    );
  },

  async acceptDispatch(emergencyId: string): Promise<DispatchAcceptResponse> {
    return apiClient<DispatchAcceptResponse>(
      `/emergencies/${emergencyId}/accept-dispatch`,
      { method: 'POST' }
    );
  },
};

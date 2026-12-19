"""Tests for citizen auth/SOS, nearby distance-band hospitals, admin CRUD, and media signatures."""

from __future__ import annotations

import httpx
import pytest

from app.models.ambulance import Ambulance
from app.models.hospital import Hospital
from app.models.user import User
from app.routers import emergencies as emergencies_router


class TestCitizenAuthAndSOS:
    """Citizen registration, SOS creation, status polling, and rate limiting."""

    async def test_register_citizen_and_duplicate_conflict(
        self, client: httpx.AsyncClient
    ) -> None:
        payload = {"email": "citizen.test@example.com", "password": "SafePassword123!"}
        resp = await client.post("/api/v1/auth/register-citizen", json=payload)
        assert resp.status_code == 201
        body = resp.json()
        assert body["email"] == "citizen.test@example.com"
        assert body["role"] == "CITIZEN"
        assert "password_hash" not in body

        dup = await client.post("/api/v1/auth/register-citizen", json=payload)
        assert dup.status_code == 409

    async def test_public_sos_lifecycle_and_non_pii_tracking(
        self, client: httpx.AsyncClient
    ) -> None:
        emergencies_router._SOS_RATE_BUCKETS.clear()

        resp = await client.post(
            "/api/v1/emergencies/public",
            json={
                "incident_type": "CARDIAC",
                "description": "Chest pain",
                "caller_name": "Sensitive Name",
                "caller_phone": "+1-555-9999",
                "latitude": 37.7749,
                "longitude": -122.4194,
            },
        )
        assert resp.status_code == 201
        created = resp.json()
        assert created["status"] == "CREATED"
        emergency_id = created["id"]

        track = await client.get(f"/api/v1/emergencies/public/{emergency_id}")
        assert track.status_code == 200
        status_body = track.json()
        assert status_body["id"] == emergency_id
        assert status_body["status"] == "CREATED"
        assert "caller_name" not in status_body
        assert "caller_phone" not in status_body
        assert "patient_info" not in status_body

    async def test_public_sos_invalid_coords_rejected(
        self, client: httpx.AsyncClient
    ) -> None:
        emergencies_router._SOS_RATE_BUCKETS.clear()
        resp = await client.post(
            "/api/v1/emergencies/public",
            json={"incident_type": "OTHER", "latitude": 120.0, "longitude": 0.0},
        )
        assert resp.status_code == 422

    async def test_public_sos_rate_limited(self, client: httpx.AsyncClient) -> None:
        emergencies_router._SOS_RATE_BUCKETS.clear()
        for _ in range(emergencies_router._SOS_RATE_LIMIT):
            r = await client.post(
                "/api/v1/emergencies/public",
                json={"incident_type": "OTHER"},
            )
            assert r.status_code == 201

        blocked = await client.post(
            "/api/v1/emergencies/public",
            json={"incident_type": "OTHER"},
        )
        assert blocked.status_code == 429


class TestNearbyHospitals:
    """Distance-band hospital discovery (2.5 km, 5 km, 10 km)."""

    async def test_nearby_hospitals_grouped_by_distance(
        self,
        client: httpx.AsyncClient,
        ambulance_headers: dict[str, str],
        sample_hospital: Hospital,
    ) -> None:
        resp = await client.get(
            "/api/v1/hospitals/nearby",
            params={"lat": 37.7749, "lng": -122.4194, "incident_type": "CARDIAC"},
            headers=ambulance_headers,
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_found"] >= 1
        assert len(data["within_2_5_km"]) >= 1
        first = data["within_2_5_km"][0]
        assert first["hospital_id"] == str(sample_hospital.id)
        assert first["eta_minutes"] >= 1
        assert "explanation" in first


class TestAdminManagementEndpoints:
    """Admin-only CRUD and emergency monitoring."""

    async def test_non_admin_forbidden(
        self,
        client: httpx.AsyncClient,
        hospital_headers: dict[str, str],
    ) -> None:
        for path in [
            "/api/v1/admin/ambulances",
            "/api/v1/admin/users",
            "/api/v1/admin/emergencies",
        ]:
            resp = await client.get(path, headers=hospital_headers)
            assert resp.status_code == 403

    async def test_admin_ambulance_user_and_emergency_views(
        self,
        client: httpx.AsyncClient,
        admin_headers: dict[str, str],
        sample_ambulance: Ambulance,
        ambulance_crew_user: User,
    ) -> None:
        create_amb = await client.post(
            "/api/v1/admin/ambulances",
            json={
                "registration_identifier": "AMB-NEW-900",
                "contact_number": "+1-555-0900",
                "operational_status": "AVAILABLE",
            },
            headers=admin_headers,
        )
        assert create_amb.status_code == 201
        amb_id = create_amb.json()["id"]

        patch_amb = await client.patch(
            f"/api/v1/admin/ambulances/{amb_id}",
            json={"operational_status": "BUSY"},
            headers=admin_headers,
        )
        assert patch_amb.status_code == 200
        assert patch_amb.json()["operational_status"] == "BUSY"

        list_amb = await client.get("/api/v1/admin/ambulances", headers=admin_headers)
        assert list_amb.status_code == 200
        idents = {a["registration_identifier"] for a in list_amb.json()}
        assert sample_ambulance.registration_identifier in idents
        assert "AMB-NEW-900" in idents

        users_resp = await client.get("/api/v1/admin/users", headers=admin_headers)
        assert users_resp.status_code == 200
        assert any(u["email"] == ambulance_crew_user.email for u in users_resp.json())
        assert all("password_hash" not in u for u in users_resp.json())

        patch_user = await client.patch(
            f"/api/v1/admin/users/{ambulance_crew_user.id}",
            json={"is_active": False},
            headers=admin_headers,
        )
        assert patch_user.status_code == 200
        assert patch_user.json()["is_active"] is False

        em_resp = await client.get("/api/v1/admin/emergencies", headers=admin_headers)
        assert em_resp.status_code == 200


class TestMediaUploadSignature:
    """Cloudinary signed upload authorization and secret protection."""

    async def test_signature_role_and_configuration_handling(
        self,
        client: httpx.AsyncClient,
        ambulance_headers: dict[str, str],
        hospital_headers: dict[str, str],
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        create_resp = await client.post(
            "/api/v1/emergencies",
            json={
                "incident_type": "TRAUMA",
                "incident_latitude": 37.7749,
                "incident_longitude": -122.4194,
            },
            headers=ambulance_headers,
        )
        assert create_resp.status_code == 201
        em_id = create_resp.json()["id"]

        # Hospital staff cannot request upload signature
        forbidden = await client.get(
            f"/api/v1/emergencies/{em_id}/media/upload-signature",
            headers=hospital_headers,
        )
        assert forbidden.status_code == 403

        # Unconfigured Cloudinary returns 503
        class _UnconfiguredSettings:
            CLOUDINARY_CLOUD_NAME = ""
            CLOUDINARY_API_KEY = ""
            CLOUDINARY_API_SECRET = ""
            MAX_IMAGE_UPLOAD_BYTES = 10485760

        monkeypatch.setattr(emergencies_router, "get_settings", lambda: _UnconfiguredSettings())
        unconfigured = await client.get(
            f"/api/v1/emergencies/{em_id}/media/upload-signature",
            headers=ambulance_headers,
        )
        assert unconfigured.status_code == 503

        # Configured Cloudinary returns signed payload without leaking secret
        class _ConfiguredSettings:
            CLOUDINARY_CLOUD_NAME = "demo-cloud"
            CLOUDINARY_API_KEY = "123456"
            CLOUDINARY_API_SECRET = "top-secret-value"
            MAX_IMAGE_UPLOAD_BYTES = 10485760

        monkeypatch.setattr(emergencies_router, "get_settings", lambda: _ConfiguredSettings())
        signed = await client.get(
            f"/api/v1/emergencies/{em_id}/media/upload-signature",
            headers=ambulance_headers,
        )
        assert signed.status_code == 200
        body = signed.json()
        assert body["cloud_name"] == "demo-cloud"
        assert body["api_key"] == "123456"
        assert body["signature"]
        assert "top-secret-value" not in str(body)

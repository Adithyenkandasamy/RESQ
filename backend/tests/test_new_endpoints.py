"""Tests for Track 2 citizen flow, ambulance verification, dispatch accept, tracking, admin CRUD, and media signatures."""

from __future__ import annotations

import httpx
import pytest

from app.models.ambulance import Ambulance
from app.models.user import User
from app.routers import emergencies as emergencies_router


class TestCitizenAuthAndTrack2Dispatch:
    """Citizen registration, authenticated SOS, verification gate, atomic accept, and live tracking."""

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

    async def test_public_sos_route_removed(self, client: httpx.AsyncClient) -> None:
        resp = await client.post(
            "/api/v1/emergencies/public",
            json={"incident_type": "CARDIAC"},
        )
        assert resp.status_code in (401, 403, 404, 405, 422)

    async def test_full_track2_dispatch_and_tracking_flow(
        self,
        client: httpx.AsyncClient,
        admin_headers: dict[str, str],
        ambulance_headers: dict[str, str],
        other_ambulance_headers: dict[str, str],
        hospital_headers: dict[str, str],
    ) -> None:
        # 1. Citizen registers once and logs in
        reg = await client.post(
            "/api/v1/auth/register-citizen",
            json={"email": "track2.citizen@example.com", "password": "SafePassword123!"},
        )
        assert reg.status_code == 201
        login = await client.post(
            "/api/v1/auth/login",
            json={"email": "track2.citizen@example.com", "password": "SafePassword123!"},
        )
        assert login.status_code == 200
        citizen_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

        # 2. Citizen creates emergency with exact GPS
        created = await client.post(
            "/api/v1/emergencies",
            json={
                "incident_type": "CARDIAC",
                "incident_description": "Chest pain",
                "incident_latitude": 37.7749,
                "incident_longitude": -122.4194,
            },
            headers=citizen_headers,
        )
        assert created.status_code == 201
        em_id = created.json()["id"]
        assert created.json()["assigned_ambulance_id"] is None

        # 3. Unrelated hospital cannot track unassigned case
        denied_track = await client.get(
            f"/api/v1/emergencies/{em_id}/tracking",
            headers=hospital_headers,
        )
        assert denied_track.status_code == 403

        # 4. First verified ambulance atomically accepts dispatch
        accepted = await client.post(
            f"/api/v1/emergencies/{em_id}/accept-dispatch",
            headers=ambulance_headers,
        )
        assert accepted.status_code == 200
        assert accepted.json()["incident_latitude"] == 37.7749

        # 5. Second ambulance gets 409 Conflict (no double-booking)
        conflict = await client.post(
            f"/api/v1/emergencies/{em_id}/accept-dispatch",
            headers=other_ambulance_headers,
        )
        assert conflict.status_code == 409

        # 6. Driver streams live GPS
        gps = await client.patch(
            "/api/v1/ambulances/me/location",
            json={"latitude": 37.7849, "longitude": -122.4094},
            headers=ambulance_headers,
        )
        assert gps.status_code == 200

        # 7. Citizen tracks assigned ambulance with live GPS and distance
        tracking = await client.get(
            f"/api/v1/emergencies/{em_id}/tracking",
            headers=citizen_headers,
        )
        assert tracking.status_code == 200
        t_body = tracking.json()
        assert t_body["assigned_ambulance"] is not None
        assert t_body["assigned_ambulance"]["latitude"] == 37.7849
        assert t_body["assigned_ambulance"]["distance_km"] is not None

        # 8. Self-registered ambulance starts PENDING and is blocked until admin approves
        crew_reg = await client.post(
            "/api/v1/auth/register-crew",
            json={
                "email": "pending.crew@example.com",
                "password": "SafePassword123!",
                "ambulance_identifier": "AMB-PENDING-1",
            },
        )
        assert crew_reg.status_code == 201
        amb_id = crew_reg.json()["ambulance_id"]

        crew_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "pending.crew@example.com", "password": "SafePassword123!"},
        )
        pending_headers = {"Authorization": f"Bearer {crew_login.json()['access_token']}"}

        created2 = await client.post(
            "/api/v1/emergencies",
            json={
                "incident_type": "ACCIDENT",
                "incident_latitude": 37.77,
                "incident_longitude": -122.41,
            },
            headers=citizen_headers,
        )
        em2_id = created2.json()["id"]

        blocked = await client.post(
            f"/api/v1/emergencies/{em2_id}/accept-dispatch",
            headers=pending_headers,
        )
        assert blocked.status_code == 403

        approved = await client.post(
            f"/api/v1/admin/ambulances/{amb_id}/approve",
            headers=admin_headers,
        )
        assert approved.status_code == 200
        assert approved.json()["verification_status"] == "APPROVED"

        now_ok = await client.post(
            f"/api/v1/emergencies/{em2_id}/accept-dispatch",
            headers=pending_headers,
        )
        assert now_ok.status_code == 200


class TestNearbyHospitals:
    """Distance-band hospital discovery (2.5 km, 5 km, 10 km)."""

    async def test_nearby_hospitals_grouped_by_distance(
        self,
        client: httpx.AsyncClient,
        ambulance_headers: dict[str, str],
        sample_hospital: object,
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

        forbidden = await client.get(
            f"/api/v1/emergencies/{em_id}/media/upload-signature",
            headers=hospital_headers,
        )
        assert forbidden.status_code == 403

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

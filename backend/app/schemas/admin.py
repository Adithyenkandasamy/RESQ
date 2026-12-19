"""Schemas for administrative operations and system summaries."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import AmbulanceStatus, EmergencyStatus, UserRole, VerificationStatus


class AdminDashboardResponse(BaseModel):
    """Aggregated operational dashboard metrics for administrators.

    Does not expose sensitive patient-identifiable data.
    """

    model_config = ConfigDict(from_attributes=True)

    total_hospitals: int = Field(..., description="Count of registered hospitals")
    total_ambulances: int = Field(..., description="Count of registered ambulances")
    available_ambulances: int = Field(..., description="Count of operational AVAILABLE ambulances")
    active_emergencies: int = Field(..., description="Count of non-terminal emergencies")
    emergencies_by_status: dict[str, int] = Field(
        ..., description="Breakdown of emergency counts by status"
    )
    total_users: int = Field(..., description="Count of active user accounts")


class AdminAmbulanceCreate(BaseModel):
    """Payload for creating a new ambulance unit."""

    model_config = ConfigDict(extra="forbid")

    registration_identifier: str = Field(..., min_length=2, max_length=100)
    contact_number: str | None = Field(default=None, max_length=50)
    operational_status: AmbulanceStatus = Field(default=AmbulanceStatus.AVAILABLE)


class AdminAmbulanceUpdate(BaseModel):
    """Payload for updating an ambulance unit."""

    model_config = ConfigDict(extra="forbid")

    registration_identifier: str | None = Field(default=None, min_length=2, max_length=100)
    contact_number: str | None = Field(default=None, max_length=50)
    operational_status: AmbulanceStatus | None = None


class AdminAmbulanceResponse(BaseModel):
    """Administrative view of an ambulance unit."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    registration_identifier: str
    contact_number: str | None = None
    operational_status: AmbulanceStatus
    verification_status: VerificationStatus = VerificationStatus.APPROVED
    latitude: float | None = None
    longitude: float | None = None
    created_at: datetime
    updated_at: datetime


class AdminUserCreate(BaseModel):
    """Payload for creating a new user account as an administrator."""

    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole = Field(default=UserRole.CITIZEN)
    is_active: bool = Field(default=True)
    hospital_id: uuid.UUID | None = None
    ambulance_id: uuid.UUID | None = None


class AdminUserUpdate(BaseModel):
    """Payload for updating a user account."""

    model_config = ConfigDict(extra="forbid")

    email: str | None = Field(default=None, min_length=3, max_length=255)
    password: str | None = Field(default=None, min_length=8, max_length=128)
    is_active: bool | None = None
    role: UserRole | None = None
    hospital_id: uuid.UUID | None = None
    ambulance_id: uuid.UUID | None = None


class AdminEmergencySummary(BaseModel):
    """Operational emergency summary for admin command monitoring."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    incident_type: str
    status: EmergencyStatus
    assigned_ambulance_id: uuid.UUID | None = None
    confirmed_hospital_id: uuid.UUID | None = None
    incident_latitude: float | None = None
    incident_longitude: float | None = None
    created_at: datetime
    updated_at: datetime

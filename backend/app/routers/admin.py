"""Administration endpoints: operational dashboard and administrative oversight."""

from __future__ import annotations

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import require_roles
from app.database import get_db_session
from app.models.ambulance import Ambulance
from app.models.emergency import Emergency
from app.models.enums import (
    AmbulanceStatus,
    EmergencyStatus,
    HospitalStatus,
    UserRole,
    VerificationStatus,
)
from app.models.hospital import Hospital
from app.models.user import User
from app.schemas.admin import (
    AdminAmbulanceCreate,
    AdminAmbulanceResponse,
    AdminAmbulanceUpdate,
    AdminDashboardResponse,
    AdminEmergencySummary,
    AdminUserCreate,
    AdminUserUpdate,
)
from app.schemas.auth import UserResponse
from app.schemas.hospital import (
    HospitalRegistrationDecision,
    HospitalRegistrationResponse,
    HospitalResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get(
    "/dashboard",
    response_model=AdminDashboardResponse,
    summary="Get administrative operational summary",
)
async def get_admin_dashboard(
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> AdminDashboardResponse:
    """Provide an aggregated operational metrics summary for administrators.

    Does not return sensitive patient details.
    """
    # Count hospitals
    hosp_count = (await session.execute(select(func.count(Hospital.id)))).scalar_one()

    # Count ambulances
    amb_count = (await session.execute(select(func.count(Ambulance.id)))).scalar_one()

    # Count available ambulances
    avail_amb_count = (
        await session.execute(
            select(func.count(Ambulance.id)).where(
                Ambulance.operational_status == AmbulanceStatus.AVAILABLE
            )
        )
    ).scalar_one()

    # Count users
    user_count = (
        await session.execute(select(func.count(User.id)).where(User.is_active.is_(True)))
    ).scalar_one()

    # Emergencies by status
    status_query = select(Emergency.status, func.count(Emergency.id)).group_by(Emergency.status)
    status_rows = (await session.execute(status_query)).all()
    by_status: dict[str, int] = {s.value: 0 for s in EmergencyStatus}
    for row_status, count in status_rows:
        by_status[row_status.value] = count

    # Active emergencies (all non-terminal)
    terminal_statuses = {EmergencyStatus.HANDOVER_COMPLETED, EmergencyStatus.CANCELLED}
    active_count = sum(
        count for s, count in by_status.items() if EmergencyStatus(s) not in terminal_statuses
    )

    return AdminDashboardResponse(
        total_hospitals=hosp_count,
        total_ambulances=amb_count,
        available_ambulances=avail_amb_count,
        active_emergencies=active_count,
        emergencies_by_status=by_status,
        total_users=user_count,
    )


# ── Hospital registration approvals ──────────────────────────────────


async def _applicant_email_for_hospital(session: AsyncSession, hospital: Hospital) -> str | None:
    """Look up the staff account bound to a hospital (most recently created first)."""
    stmt = (
        select(User.email)
        .where(
            User.hospital_id == hospital.id,
            User.role == UserRole.HOSPITAL_STAFF,
        )
        .order_by(User.created_at.desc())
        .limit(1)
    )
    result = await session.execute(stmt)
    return result.scalar_one_or_none()


@router.get(
    "/hospital-registrations",
    response_model=list[HospitalRegistrationResponse],
    summary="List hospital registrations for administrative review",
)
async def list_hospital_registrations(
    hospital_status: HospitalStatus | None = Query(
        default=None, alias="status", description="Filter by registration status"
    ),
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> list[HospitalRegistrationResponse]:
    """Return hospitals grouped for review, defaulting to pending applications first."""
    stmt = select(Hospital)
    if hospital_status is not None:
        stmt = stmt.where(Hospital.status == hospital_status)

    # Pending first, then newest first
    stmt = stmt.order_by(
        Hospital.status == HospitalStatus.PENDING,
        Hospital.created_at.desc(),
    )
    result = await session.execute(stmt)
    hospitals = list(result.scalars().all())

    items: list[HospitalRegistrationResponse] = []
    for hospital in hospitals:
        items.append(
            HospitalRegistrationResponse(
                hospital=HospitalResponse.model_validate(hospital),
                applicant_email=await _applicant_email_for_hospital(session, hospital),
            )
        )
    return items


@router.post(
    "/hospital-registrations/{hospital_id}/approve",
    response_model=HospitalRegistrationResponse,
    summary="Approve a pending hospital registration",
)
async def approve_hospital_registration(
    hospital_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> HospitalRegistrationResponse:
    """Activate a hospital application, granting its staff login access."""
    hospital = await session.get(Hospital, hospital_id)
    if hospital is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hospital application not found.",
        )

    if hospital.status == HospitalStatus.REJECTED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot approve a hospital that was previously rejected.",
        )

    hospital.status = HospitalStatus.APPROVED
    hospital.rejection_reason = None

    # Activate the staff accounts bound to this hospital
    staff_stmt = (
        select(User)
        .where(
            User.hospital_id == hospital.id,
            User.role == UserRole.HOSPITAL_STAFF,
            User.is_active.is_(False),
        )
    )
    staff_users = list((await session.execute(staff_stmt)).scalars().all())
    for staff_user in staff_users:
        staff_user.is_active = True

    await session.commit()
    await session.refresh(hospital)

    logger.info(
        "Hospital registration approved: %s (%s), activated %d staff account(s)",
        hospital.name,
        hospital.id,
        len(staff_users),
    )
    return HospitalRegistrationResponse(
        hospital=HospitalResponse.model_validate(hospital),
        applicant_email=await _applicant_email_for_hospital(session, hospital),
    )

@router.post(
    "/hospital-registrations/{hospital_id}/reject",
    response_model=HospitalRegistrationResponse,
    status_code=status.HTTP_200_OK,
    summary="Reject a pending hospital registration",
)
async def reject_hospital_registration(
    hospital_id: uuid.UUID,
    payload: HospitalRegistrationDecision | None = None,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> HospitalRegistrationResponse:
    """Reject a hospital application, keeping its staff account inactive."""
    hospital = await session.get(Hospital, hospital_id)
    if hospital is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hospital application not found.",
        )

    if hospital.status == HospitalStatus.APPROVED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot reject a hospital that has already been approved.",
        )

    reason = (payload.reason if payload else None) or "Application rejected."
    hospital.status = HospitalStatus.REJECTED
    hospital.rejection_reason = reason

    # Keep all bound staff accounts inactive so they cannot sign in
    staff_stmt = select(User).where(
        User.hospital_id == hospital.id,
        User.role == UserRole.HOSPITAL_STAFF,
        User.is_active.is_(True),
    )
    staff_users = list((await session.execute(staff_stmt)).scalars().all())
    for staff_user in staff_users:
        staff_user.is_active = False

    await session.commit()
    await session.refresh(hospital)

    logger.info(
        "Hospital registration rejected: %s (%s) reason=%s",
        hospital.name,
        hospital.id,
        reason,
    )
    return HospitalRegistrationResponse(
        hospital=HospitalResponse.model_validate(hospital),
        applicant_email=await _applicant_email_for_hospital(session, hospital),
    )


# ── Admin Ambulance Fleet Management ─────────────────────────────────


@router.get(
    "/ambulances",
    response_model=list[AdminAmbulanceResponse],
    summary="List all ambulance units",
)
async def list_admin_ambulances(
    operational_status: AmbulanceStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=100),
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> list[AdminAmbulanceResponse]:
    """Return all registered ambulances with optional status/search filtering."""
    stmt = select(Ambulance).order_by(Ambulance.registration_identifier.asc())
    if operational_status is not None:
        stmt = stmt.where(Ambulance.operational_status == operational_status)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(Ambulance.registration_identifier.ilike(pattern))
    rows = list((await session.execute(stmt)).scalars().all())
    return [AdminAmbulanceResponse.model_validate(a) for a in rows]


@router.post(
    "/ambulances",
    response_model=AdminAmbulanceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new ambulance unit",
)
async def create_admin_ambulance(
    payload: AdminAmbulanceCreate,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> AdminAmbulanceResponse:
    """Register a new ambulance unit."""
    ident = payload.registration_identifier.strip().upper()
    existing = await session.execute(
        select(Ambulance).where(Ambulance.registration_identifier == ident)
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An ambulance with this registration identifier already exists.",
        )
    ambulance = Ambulance(
        registration_identifier=ident,
        contact_number=payload.contact_number,
        operational_status=payload.operational_status,
    )
    session.add(ambulance)
    await session.commit()
    await session.refresh(ambulance)
    return AdminAmbulanceResponse.model_validate(ambulance)


@router.patch(
    "/ambulances/{ambulance_id}",
    response_model=AdminAmbulanceResponse,
    summary="Update an ambulance unit",
)
async def update_admin_ambulance(
    ambulance_id: uuid.UUID,
    payload: AdminAmbulanceUpdate,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> AdminAmbulanceResponse:
    """Update ambulance details or operational status."""
    ambulance = await session.get(Ambulance, ambulance_id)
    if ambulance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ambulance not found.",
        )
    if payload.registration_identifier is not None:
        ambulance.registration_identifier = payload.registration_identifier.strip().upper()
    if payload.contact_number is not None:
        ambulance.contact_number = payload.contact_number
    if payload.operational_status is not None:
        ambulance.operational_status = payload.operational_status
    await session.commit()
    await session.refresh(ambulance)
    return AdminAmbulanceResponse.model_validate(ambulance)


@router.post(
    "/ambulances/{ambulance_id}/approve",
    response_model=AdminAmbulanceResponse,
    summary="Verify and approve an ambulance unit once",
)
async def approve_admin_ambulance(
    ambulance_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> AdminAmbulanceResponse:
    """Approve an ambulance unit so it can receive citizen dispatch alerts."""
    ambulance = await session.get(Ambulance, ambulance_id)
    if ambulance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ambulance not found.",
        )
    ambulance.verification_status = VerificationStatus.APPROVED
    if ambulance.operational_status == AmbulanceStatus.OUT_OF_SERVICE:
        ambulance.operational_status = AmbulanceStatus.AVAILABLE
    # Unit verification does not itself prove each crew member's identity.
    # Admins must verify and activate crew accounts individually.
    await session.commit()
    await session.refresh(ambulance)
    return AdminAmbulanceResponse.model_validate(ambulance)


@router.post(
    "/ambulances/{ambulance_id}/reject",
    response_model=AdminAmbulanceResponse,
    summary="Reject an ambulance unit verification",
)
async def reject_admin_ambulance(
    ambulance_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> AdminAmbulanceResponse:
    """Reject an ambulance unit so it cannot receive citizen dispatch alerts."""
    ambulance = await session.get(Ambulance, ambulance_id)
    if ambulance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ambulance not found.",
        )
    ambulance.verification_status = VerificationStatus.REJECTED
    ambulance.operational_status = AmbulanceStatus.OUT_OF_SERVICE
    crew_result = await session.execute(
        select(User).where(User.ambulance_id == ambulance.id)
    )
    for crew_member in crew_result.scalars().all():
        crew_member.is_active = False
    await session.commit()
    await session.refresh(ambulance)
    return AdminAmbulanceResponse.model_validate(ambulance)


# ── Admin User Management ────────────────────────────────────────────


@router.get(
    "/users",
    response_model=list[UserResponse],
    summary="List system users",
)
async def list_admin_users(
    role: UserRole | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> list[UserResponse]:
    """Return user accounts without exposing password hashes."""
    stmt = select(User).order_by(User.created_at.desc())
    if role is not None:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active == is_active)
    users = list((await session.execute(stmt)).scalars().all())
    return [UserResponse.model_validate(u) for u in users]


@router.post(
    "/users",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new user account",
)
async def create_admin_user(
    payload: AdminUserCreate,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> UserResponse:
    """Create a user of any role with a securely hashed password."""
    from app.core.security import hash_password

    normalized_email = payload.email.strip().lower()
    existing = await session.execute(select(User).where(User.email == normalized_email))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email address already exists.",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
        hospital_id=payload.hospital_id,
        ambulance_id=payload.ambulance_id,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return UserResponse.model_validate(user)


@router.patch(
    "/users/{user_id}",
    response_model=UserResponse,
    summary="Update a user account",
)
async def update_admin_user(
    user_id: uuid.UUID,
    payload: AdminUserUpdate,
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> UserResponse:
    """Update email, password, role, active state, or facility assignments."""
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )
    if payload.email is not None:
        normalized_email = payload.email.strip().lower()
        if normalized_email != user.email:
            existing = await session.execute(select(User).where(User.email == normalized_email))
            if existing.scalar_one_or_none() is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Another user already uses this email address.",
                )
            user.email = normalized_email
    if payload.password is not None:
        from app.core.security import hash_password

        user.password_hash = hash_password(payload.password)
    if payload.is_active is not None:
        user.is_active = payload.is_active
    if payload.role is not None:
        user.role = payload.role
    if payload.hospital_id is not None:
        user.hospital_id = payload.hospital_id
    if payload.ambulance_id is not None:
        user.ambulance_id = payload.ambulance_id
    await session.commit()
    await session.refresh(user)
    return UserResponse.model_validate(user)


@router.delete(
    "/users/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    summary="Delete a user account",
)
async def delete_admin_user(
    user_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_admin: User = Depends(require_roles(UserRole.ADMIN)),
) -> Response:
    """Delete a user account, refusing self-delete or records linked to emergencies."""
    from sqlalchemy.exc import IntegrityError

    if user_id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own administrator account.",
        )
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )
    await session.delete(user)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This user is linked to historical emergency records and cannot be deleted. Deactivate the account instead.",
        ) from None
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ── Admin Emergency Monitoring ───────────────────────────────────────


@router.get(
    "/emergencies",
    response_model=list[AdminEmergencySummary],
    summary="List emergencies for command center monitoring",
)
async def list_admin_emergencies(
    emergency_status: EmergencyStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> list[AdminEmergencySummary]:
    """Return operational emergency summaries without sensitive patient PII."""
    stmt = select(Emergency).order_by(Emergency.created_at.desc()).limit(limit)
    if emergency_status is not None:
        stmt = stmt.where(Emergency.status == emergency_status)
    rows = list((await session.execute(stmt)).scalars().all())
    return [AdminEmergencySummary.model_validate(e) for e in rows]


@router.get(
    "/audit-history",
    summary="List immutable emergency audit history events",
)
async def list_admin_audit_history(
    event_type: str | None = Query(default=None, max_length=50),
    emergency_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    session: AsyncSession = Depends(get_db_session),
    _: User = Depends(require_roles(UserRole.ADMIN)),
) -> list[dict[str, object]]:
    """Return recent immutable audit events from emergency_history."""
    from app.models.emergency_history import EmergencyHistory

    stmt = select(EmergencyHistory).order_by(EmergencyHistory.created_at.desc()).limit(limit)
    if event_type:
        stmt = stmt.where(EmergencyHistory.event_type == event_type.strip().upper())
    if emergency_id is not None:
        stmt = stmt.where(EmergencyHistory.emergency_id == emergency_id)
    rows = list((await session.execute(stmt)).scalars().all())
    return [
        {
            "id": str(ev.id),
            "emergency_id": str(ev.emergency_id),
            "actor_user_id": str(ev.actor_user_id) if ev.actor_user_id else None,
            "event_type": ev.event_type,
            "previous_status": ev.previous_status,
            "new_status": ev.new_status,
            "details": ev.details,
            "created_at": ev.created_at.isoformat(),
        }
        for ev in rows
    ]

"""Emergency management endpoints: creation, retrieval, updates, and audit history."""

from __future__ import annotations

import logging
import math
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from pydantic import BaseModel
from sqlalchemy import func, inspect, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.config import get_settings
from app.core.auth import get_current_user
from app.core.socket import (
    notify_dispatch_assigned,
    notify_dispatch_offer,
    notify_emergency_created,
    notify_emergency_location_updated,
    notify_emergency_status_updated,
    notify_handover_confirmed,
    notify_hospital_request_created,
)
from app.database import get_db_session
from app.models.ambulance import Ambulance
from app.models.emergency import Emergency
from app.models.emergency_history import EmergencyHistory
from app.models.enums import (
    ALLOWED_STATUS_TRANSITIONS,
    AmbulanceStatus,
    EmergencyStatus,
    HospitalRequestStatus,
    UserRole,
    VerificationStatus,
    can_transition,
)
from app.models.hospital import Hospital
from app.models.hospital_request import HospitalRequest
from app.models.user import User
from app.schemas.ai import (
    ExtractionRequest,
    ExtractionVerificationRequest,
    FirstAidGuidanceResponse,
    HandoverConfirmationRequest,
    HandoverSummaryResponse,
    ObservationExtractionResponse,
    TranscriptionResponse,
)
from app.schemas.common import PaginatedResponse
from app.schemas.emergency import (
    EmergencyCreate,
    EmergencyHistoryResponse,
    EmergencyLocationUpdate,
    EmergencyPatientUpdate,
    EmergencyResponse,
    EmergencyStatusUpdate,
)
from app.schemas.hospital_request import (
    ConfirmedAssignmentResponse,
    HospitalMatchCandidateResponse,
    HospitalMatchResponse,
    HospitalRequestResponse,
)
from app.services.elevenlabs import transcribe_audio_file, validate_audio_file
from app.services.groq import (
    extract_observations,
    generate_first_aid,
    generate_handover,
)
from app.services.hospital_matching import HospitalMatchingService, haversine_distance

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/emergencies", tags=["Emergencies"])
MAX_DISPATCH_LOCATION_AGE = timedelta(minutes=5)


def _has_fresh_ambulance_location(ambulance: Ambulance) -> bool:
    if (
        ambulance.latitude is None
        or ambulance.longitude is None
        or ambulance.location_updated_at is None
    ):
        return False
    captured_at = ambulance.location_updated_at
    if captured_at.tzinfo is None:
        captured_at = captured_at.replace(tzinfo=timezone.utc)
    age = datetime.now(timezone.utc) - captured_at
    return timedelta(0) <= age <= MAX_DISPATCH_LOCATION_AGE


async def _check_emergency_access(emergency: Emergency, user: User, session: AsyncSession) -> None:
    """Verify that the user has permission to view this emergency incident."""
    if user.role == UserRole.ADMIN:
        return

    if user.role == UserRole.CITIZEN:
        if emergency.created_by_id == user.id:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You did not create this emergency case.",
        )

    if user.role == UserRole.AMBULANCE_CREW:
        if emergency.created_by_id == user.id or (
            user.ambulance_id is not None and emergency.assigned_ambulance_id == user.ambulance_id
        ):
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You are not assigned to this emergency case.",
        )

    if user.role == UserRole.HOSPITAL_STAFF:
        if user.hospital_id is not None:
            # 1. Confirmed destination hospital always has full access
            if emergency.confirmed_hospital_id == user.hospital_id:
                return
            # 2. Candidate hospital with dispatched admission request
            stmt_req = select(HospitalRequest.id).where(
                HospitalRequest.emergency_id == emergency.id,
                HospitalRequest.hospital_id == user.hospital_id,
                HospitalRequest.status.in_(
                    [HospitalRequestStatus.PENDING, HospitalRequestStatus.ACCEPTED]
                ),
            )
            req_res = await session.execute(stmt_req)
            if req_res.scalar_one_or_none() is not None:
                return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Your hospital is not associated with this emergency case.",
        )

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Access denied for this role.",
    )


def _check_emergency_update_permission(emergency: Emergency, user: User) -> None:
    """Verify that the user has permission to modify this emergency incident."""
    if user.role == UserRole.ADMIN:
        return

    if user.role == UserRole.AMBULANCE_CREW:
        if emergency.created_by_id == user.id or (
            user.ambulance_id is not None and emergency.assigned_ambulance_id == user.ambulance_id
        ):
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: You cannot modify an emergency not assigned to your crew.",
        )

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hospital staff and unauthorized roles cannot modify field emergency data directly.",
    )


def _build_emergency_response(emergency: Emergency) -> EmergencyResponse:
    """Build response with distinctly separated location types and AI artifacts."""
    resp = EmergencyResponse.model_validate(emergency)
    state = inspect(emergency)
    amb = state.dict.get("assigned_ambulance")
    if amb is not None and getattr(amb, "latitude", None) is not None:
        resp.ambulance_latitude = amb.latitude
        resp.ambulance_longitude = amb.longitude
        resp.ambulance_location_updated_at = amb.location_updated_at

    hosp = state.dict.get("confirmed_hospital")
    if hosp is not None and getattr(hosp, "name", None) is not None:
        resp.hospital_name = hosp.name
        resp.hospital_latitude = hosp.latitude
        resp.hospital_longitude = hosp.longitude
    return resp


async def _run_post_booking_ai(emergency_id: uuid.UUID) -> None:
    """Background task to run structured observation extraction and handover summaries with Groq."""
    try:
        from app.database import get_db_session

        async for session in get_db_session():
            stmt = (
                select(Emergency)
                .options(
                    selectinload(Emergency.assigned_ambulance),
                    selectinload(Emergency.confirmed_hospital),
                )
                .where(Emergency.id == emergency_id)
            )
            emergency = (await session.execute(stmt)).scalar_one_or_none()
            if not emergency:
                return

            source_text = emergency.incident_description or f"Incident: {emergency.incident_type}"
            if emergency.transcription and emergency.transcription.get("transcript"):
                source_text = f"{source_text}. Audio transcript: {emergency.transcription['transcript']}"

            # Extract structured observations without overwriting coordinates or patient facts
            extraction = await extract_observations(source_text)
            if emergency.ai_extractions is None:
                emergency.ai_extractions = []
            emergency.ai_extractions.append(extraction.model_dump())

            # Prepare initial handover summary draft
            context = {
                "incident_type": emergency.incident_type,
                "incident_description": emergency.incident_description,
                "patient_info": emergency.patient_info,
                "status": emergency.status.value,
                "incident_latitude": emergency.incident_latitude,
                "incident_longitude": emergency.incident_longitude,
            }
            handover = await generate_handover(context)
            emergency.handover_summary = handover.model_dump()
            emergency.updated_at = datetime.now(timezone.utc)

            await session.commit()
            logger.info("Post-booking AI extraction completed for emergency %s", emergency_id)
            break
    except Exception as exc:
        logger.warning("Post-booking AI background processing notice: %s", exc)


async def _run_hospital_matching_bg(emergency_id: uuid.UUID) -> None:
    """Automatically evaluate candidates and dispatch admission requests upon creation."""
    try:
        from app.database import get_db_session

        async for session in get_db_session():
            stmt = select(Emergency).where(Emergency.id == emergency_id)
            res = await session.execute(stmt)
            emergency = res.scalar_one_or_none()
            if not emergency or emergency.confirmed_hospital_id is not None:
                return

            settings = get_settings()
            candidates = await HospitalMatchingService.match_hospitals(
                session=session,
                emergency=emergency,
                max_candidates=settings.HOSPITAL_MATCH_MAX_CANDIDATES,
                search_radius_km=settings.HOSPITAL_MATCH_SEARCH_RADIUS_KM,
            )
            now = datetime.now(timezone.utc)
            deadline = now + timedelta(seconds=settings.HOSPITAL_RESPONSE_TIMEOUT_SECONDS)

            created_requests = []
            for cand in candidates:
                chk_stmt = select(HospitalRequest).where(
                    HospitalRequest.emergency_id == emergency.id,
                    HospitalRequest.hospital_id == cand.hospital_id,
                    HospitalRequest.status.in_(
                        [
                            HospitalRequestStatus.PENDING,
                            HospitalRequestStatus.ACCEPTED,
                        ]
                    ),
                )
                existing = (await session.execute(chk_stmt)).scalar_one_or_none()
                if existing is None:
                    new_req = HospitalRequest(
                        emergency_id=emergency.id,
                        hospital_id=cand.hospital_id,
                        status=HospitalRequestStatus.PENDING,
                        response_deadline=deadline,
                    )
                    session.add(new_req)
                    created_requests.append(new_req)

            await session.commit()
            for req in created_requests:
                await notify_hospital_request_created(
                    hospital_id=req.hospital_id,
                    request_id=req.id,
                    emergency_id=emergency.id,
                    incident_type=emergency.incident_type,
                    response_deadline=deadline.isoformat(),
                )
            logger.info("Automatic background hospital matching created %d requests for emergency %s", len(created_requests), emergency.id)
            break
    except Exception as exc:
        logger.warning("Background hospital matching notice: %s", exc)


@router.post(
    "/{emergency_id}/accept-dispatch",
    summary="Atomically accept an unassigned citizen emergency dispatch",
)
async def accept_dispatch(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """Allow a verified ambulance crew to atomically claim an unassigned emergency."""
    if current_user.role != UserRole.AMBULANCE_CREW or current_user.ambulance_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified ambulance crew members can accept dispatch alerts.",
        )

    ambulance = await session.get(Ambulance, current_user.ambulance_id)
    if ambulance is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ambulance not found.")
    if ambulance.verification_status != VerificationStatus.APPROVED:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your ambulance unit must be verified by an administrator before accepting dispatches.",
        )
    if ambulance.operational_status != AmbulanceStatus.AVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Your ambulance must be marked available before accepting a dispatch.",
        )

    emergency = await session.get(Emergency, emergency_id)
    if emergency is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency not found.")
    creator = await session.get(User, emergency.created_by_id)
    if creator is None or creator.role != UserRole.CITIZEN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This dispatch offer is not available to ambulance crews.",
        )
    if (
        emergency.incident_latitude is None
        or emergency.incident_longitude is None
        or ambulance.latitude is None
        or ambulance.longitude is None
        or not _has_fresh_ambulance_location(ambulance)
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A reliable location is unavailable. Contact dispatch for coordination.",
        )
    if haversine_distance(
        emergency.incident_latitude,
        emergency.incident_longitude,
        ambulance.latitude,
        ambulance.longitude,
    ) > 10.0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This dispatch is outside your current response area.",
        )

    # Atomic conditional update prevents two ambulances from double-claiming one patient
    stmt = (
        update(Emergency)
        .where(
            Emergency.id == emergency_id,
            Emergency.assigned_ambulance_id.is_(None),
            Emergency.status == EmergencyStatus.CREATED,
        )
        .values(
            assigned_ambulance_id=ambulance.id,
            updated_at=datetime.now(timezone.utc),
        )
        .returning(Emergency.id)
    )
    result = await session.execute(stmt)
    if result.scalar_one_or_none() is None:
        existing = await session.get(Emergency, emergency_id)
        if existing is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency not found.")
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This emergency has already been accepted by another ambulance.",
        )

    ambulance.operational_status = AmbulanceStatus.EN_ROUTE
    ambulance.updated_at = datetime.now(timezone.utc)
    session.add(
        EmergencyHistory(
            emergency_id=emergency_id,
            actor_user_id=current_user.id,
            event_type="AMBULANCE_ASSIGNED",
            details={"ambulance_id": str(ambulance.id), "unit": ambulance.registration_identifier},
        )
    )
    await session.commit()

    emergency = await session.get(Emergency, emergency_id)
    assert emergency is not None

    await notify_dispatch_assigned(
        emergency_id=emergency.id,
        ambulance_id=ambulance.id,
        ambulance_identifier=ambulance.registration_identifier,
        ambulance_latitude=ambulance.latitude,
        ambulance_longitude=ambulance.longitude,
    )

    return {
        "emergency_id": str(emergency.id),
        "incident_type": emergency.incident_type,
        "incident_description": emergency.incident_description,
        "patient_info": emergency.patient_info,
        "incident_latitude": emergency.incident_latitude,
        "incident_longitude": emergency.incident_longitude,
        "status": emergency.status.value,
        "assigned_ambulance_id": str(ambulance.id),
        "ambulance_identifier": ambulance.registration_identifier,
    }


@router.get(
    "/{emergency_id}/tracking",
    summary="Authorized live tracking view for a citizen, driver, hospital, or admin",
)
async def get_emergency_tracking(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """Return authoritative emergency status and live assigned ambulance GPS."""
    emergency = await session.get(Emergency, emergency_id)
    if emergency is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency not found.")

    allowed = (
        current_user.role == UserRole.ADMIN
        or emergency.created_by_id == current_user.id
        or (
            current_user.role == UserRole.AMBULANCE_CREW
            and current_user.ambulance_id is not None
            and emergency.assigned_ambulance_id == current_user.ambulance_id
        )
        or (
            current_user.role == UserRole.HOSPITAL_STAFF
            and current_user.hospital_id is not None
            and emergency.confirmed_hospital_id == current_user.hospital_id
        )
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to track this emergency.",
        )

    amb_data: dict[str, object] | None = None
    distance_km: float | None = None
    if emergency.assigned_ambulance_id is not None:
        ambulance = await session.get(Ambulance, emergency.assigned_ambulance_id)
        if ambulance is not None:
            if (
                emergency.incident_latitude is not None
                and emergency.incident_longitude is not None
                and ambulance.latitude is not None
                and ambulance.longitude is not None
            ):
                distance_km = haversine_distance(
                    emergency.incident_latitude,
                    emergency.incident_longitude,
                    ambulance.latitude,
                    ambulance.longitude,
                )
            amb_data = {
                "id": str(ambulance.id),
                "registration_identifier": ambulance.registration_identifier,
                "operational_status": ambulance.operational_status.value,
                "latitude": ambulance.latitude,
                "longitude": ambulance.longitude,
                "location_updated_at": ambulance.location_updated_at.isoformat()
                if ambulance.location_updated_at
                else None,
                "distance_km": distance_km,
            }

    return {
        "emergency_id": str(emergency.id),
        "incident_type": emergency.incident_type,
        "status": emergency.status.value,
        "incident_latitude": emergency.incident_latitude,
        "incident_longitude": emergency.incident_longitude,
        "assigned_ambulance": amb_data,
        "confirmed_hospital_id": str(emergency.confirmed_hospital_id)
        if emergency.confirmed_hospital_id
        else None,
        "updated_at": emergency.updated_at.isoformat(),
    }


_ALLOWED_IMAGE_PREFIXES = (
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/png;base64,",
    "data:image/webp;base64,",
    "https://",
)
_MAX_IMAGES_PER_EMERGENCY = 5


class EmergencyImageUpload(BaseModel):
    """Validated scene or patient photograph payload (HTTPS URL or base64 data URI)."""

    image_url: str


@router.post(
    "/{emergency_id}/images",
    status_code=status.HTTP_201_CREATED,
    summary="Attach a scene or patient image to an emergency",
)
async def upload_emergency_image(
    emergency_id: uuid.UUID,
    payload: EmergencyImageUpload,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """Attach a validated image (citizen creator, assigned ambulance crew, or admin)."""
    emergency = await session.get(Emergency, emergency_id)
    if emergency is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency not found.")

    await _check_emergency_access(emergency, current_user, session)

    url = payload.image_url.strip()
    if not url.startswith(_ALLOWED_IMAGE_PREFIXES):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Only JPEG, PNG, WebP data URIs or HTTPS image URLs are allowed.",
        )
    if len(url) > 4_000_000:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Image payload is too large (max ~3 MB binary).",
        )

    info = dict(emergency.patient_info or {})
    existing = list(info.get("images") or [])
    if len(existing) >= _MAX_IMAGES_PER_EMERGENCY:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Maximum of {_MAX_IMAGES_PER_EMERGENCY} images allowed per emergency.",
        )
    existing.append(url)
    info["images"] = existing
    if "image_url" not in info:
        info["image_url"] = url
    emergency.patient_info = info
    emergency.updated_at = datetime.now(timezone.utc)

    from sqlalchemy.orm.attributes import flag_modified

    flag_modified(emergency, "patient_info")
    await session.commit()
    return {"emergency_id": str(emergency.id), "total_images": len(existing), "images": existing}


@router.get(
    "/{emergency_id}/images",
    summary="List scene and patient images attached to an emergency",
)
async def list_emergency_images(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """Return attached images for authorized roles (creator, crew, hospital, admin)."""
    emergency = await session.get(Emergency, emergency_id)
    if emergency is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency not found.")

    await _check_emergency_access(emergency, current_user, session)

    info = emergency.patient_info or {}
    images = list(info.get("images") or [])
    single = info.get("image_url")
    if single and single not in images:
        images.insert(0, single)
    return {"emergency_id": str(emergency.id), "images": images}


@router.get(
    "/{emergency_id}/media/upload-signature",
    summary="Generate a signed Cloudinary upload payload for patient images",
)
async def get_media_upload_signature(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    """Return short-lived Cloudinary signature without exposing the API secret."""
    if current_user.role not in {UserRole.AMBULANCE_CREW, UserRole.ADMIN}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only ambulance crew or admins may request media upload signatures.",
        )
    emergency = await session.get(Emergency, emergency_id)
    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency not found.",
        )
    await _check_emergency_access(emergency, current_user, session)

    settings = get_settings()
    if (
        not settings.CLOUDINARY_CLOUD_NAME
        or not settings.CLOUDINARY_API_KEY
        or not settings.CLOUDINARY_API_SECRET
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Cloudinary media uploads are not configured on this server.",
        )

    import hashlib

    timestamp = int(datetime.now(timezone.utc).timestamp())
    folder = f"resq/emergencies/{emergency_id}"
    params_to_sign = f"folder={folder}&timestamp={timestamp}"
    signature = hashlib.sha1(
        f"{params_to_sign}{settings.CLOUDINARY_API_SECRET}".encode()
    ).hexdigest()

    return {
        "cloud_name": settings.CLOUDINARY_CLOUD_NAME,
        "api_key": settings.CLOUDINARY_API_KEY,
        "timestamp": timestamp,
        "folder": folder,
        "signature": signature,
        "max_bytes": settings.MAX_IMAGE_UPLOAD_BYTES,
        "allowed_formats": ["jpg", "jpeg", "png", "webp"],
    }


@router.post(
    "",
    response_model=EmergencyResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new emergency incident",
)
async def create_emergency(
    payload: EmergencyCreate,
    background_tasks: BackgroundTasks,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> EmergencyResponse:
    """Create an emergency case.

    Permitted for CITIZEN, AMBULANCE_CREW, and ADMIN users.
    When created by a CITIZEN, nearby verified AVAILABLE ambulances are alerted directly.
    """
    if current_user.role not in (UserRole.ADMIN, UserRole.AMBULANCE_CREW, UserRole.CITIZEN):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only citizens, ambulance crew, and administrators can report emergency cases.",
        )

    if current_user.role == UserRole.ADMIN:
        assigned_ambulance_id = payload.assigned_ambulance_id
    elif current_user.role == UserRole.AMBULANCE_CREW:
        assigned_ambulance_id = current_user.ambulance_id
    else:
        assigned_ambulance_id = None

    captured_at = payload.location_captured_at or (
        datetime.now(timezone.utc) if payload.incident_latitude is not None else None
    )

    emergency = Emergency(
        created_by_id=current_user.id,
        assigned_ambulance_id=assigned_ambulance_id,
        incident_type=payload.incident_type,
        incident_description=payload.incident_description,
        patient_info=payload.patient_info,
        incident_latitude=payload.incident_latitude,
        incident_longitude=payload.incident_longitude,
        location_captured_at=captured_at,
        status=EmergencyStatus.CREATED,
    )
    session.add(emergency)
    await session.flush()  # Generate emergency.id

    # Create initial audit log entry
    history_entry = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="CREATED",
        new_status=EmergencyStatus.CREATED.value,
        details={"incident_type": emergency.incident_type},
    )
    session.add(history_entry)

    await session.commit()

    # Eager load relationships for response
    stmt_reload = (
        select(Emergency)
        .options(
            selectinload(Emergency.assigned_ambulance),
            selectinload(Emergency.confirmed_hospital),
        )
        .where(Emergency.id == emergency.id)
    )
    reloaded = (await session.execute(stmt_reload)).scalar_one()

    # Emit Socket.IO event AFTER commit
    await notify_emergency_created(
        emergency_id=emergency.id,
        status=emergency.status.value,
        incident_type=emergency.incident_type,
        assigned_ambulance_id=emergency.assigned_ambulance_id,
        incident_latitude=emergency.incident_latitude,
        incident_longitude=emergency.incident_longitude,
    )

    # Only offer GPS-located requests to units whose own location is fresh enough
    # to calculate a meaningful proximity. Location-less requests remain visible
    # to dispatch for manual coordination.
    if (
        current_user.role == UserRole.CITIZEN
        and emergency.incident_latitude is not None
        and emergency.incident_longitude is not None
    ):
        amb_stmt = select(Ambulance).where(
            Ambulance.verification_status == VerificationStatus.APPROVED,
            Ambulance.operational_status == AmbulanceStatus.AVAILABLE,
        )
        available_units = list((await session.execute(amb_stmt)).scalars().all())
        ranked: list[tuple[float, Ambulance]] = []
        for unit in available_units:
            if not _has_fresh_ambulance_location(unit):
                continue
            # The helper validates these fields at runtime, but mypy cannot
            # carry that guarantee across a helper call.
            if unit.latitude is None or unit.longitude is None:
                continue
            dist = haversine_distance(
                emergency.incident_latitude,
                emergency.incident_longitude,
                unit.latitude,
                unit.longitude,
            )
            if dist <= 10.0:
                ranked.append((dist, unit))
        ranked.sort(key=lambda pair: pair[0])
        for dist, unit in ranked[:5]:
            await notify_dispatch_offer(
                emergency_id=emergency.id,
                ambulance_id=unit.id,
                incident_type=emergency.incident_type,
                distance_km=None if dist == 9999.0 else dist,
                incident_latitude=emergency.incident_latitude,
                incident_longitude=emergency.incident_longitude,
            )

    # Trigger post-booking AI background task asynchronously
    background_tasks.add_task(_run_post_booking_ai, emergency.id)
    background_tasks.add_task(_run_hospital_matching_bg, emergency.id)

    logger.info("Emergency incident created: %s by user %s", emergency.id, current_user.id)
    return _build_emergency_response(reloaded)


@router.get(
    "",
    response_model=PaginatedResponse[EmergencyResponse],
    summary="List accessible emergency incidents",
)
async def list_emergencies(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(20, ge=1, le=100, description="Items per page"),
    status_filter: EmergencyStatus | None = Query(
        None, alias="status", description="Filter by status"
    ),
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> PaginatedResponse[EmergencyResponse]:
    """Retrieve emergencies accessible to the authenticated user."""
    offset = (page - 1) * page_size

    base_query = select(Emergency)

    # Apply role scoping
    if current_user.role == UserRole.ADMIN:
        pass  # Admins can view all emergencies
    elif current_user.role == UserRole.AMBULANCE_CREW:
        conditions = [Emergency.created_by_id == current_user.id]
        if current_user.ambulance_id is not None:
            conditions.append(Emergency.assigned_ambulance_id == current_user.ambulance_id)
        from sqlalchemy import or_

        base_query = base_query.where(or_(*conditions))
    elif current_user.role == UserRole.HOSPITAL_STAFF:
        if current_user.hospital_id is None:
            # Not associated with a hospital - cannot see any emergencies
            return PaginatedResponse[EmergencyResponse](
                items=[], total=0, page=page, page_size=page_size, total_pages=0
            )
        from sqlalchemy import or_

        req_subquery = select(HospitalRequest.emergency_id).where(
            HospitalRequest.hospital_id == current_user.hospital_id
        )
        base_query = base_query.where(
            or_(
                Emergency.confirmed_hospital_id == current_user.hospital_id,
                Emergency.id.in_(req_subquery),
            )
        )
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Role not authorized to list emergencies.",
        )

    if status_filter is not None:
        base_query = base_query.where(Emergency.status == status_filter)

    # Count total
    count_query = select(func.count()).select_from(base_query.subquery())
    total_result = await session.execute(count_query)
    total = total_result.scalar_one()

    # Query page items with eager loaded distinct locations
    stmt = (
        base_query.options(
            selectinload(Emergency.assigned_ambulance),
            selectinload(Emergency.confirmed_hospital),
        )
        .order_by(Emergency.created_at.desc())
        .offset(offset)
        .limit(page_size)
    )
    result = await session.execute(stmt)
    emergencies = list(result.scalars().all())

    total_pages = math.ceil(total / page_size) if total > 0 else 0

    return PaginatedResponse[EmergencyResponse](
        items=[_build_emergency_response(e) for e in emergencies],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get(
    "/{emergency_id}",
    response_model=EmergencyResponse,
    summary="Retrieve an emergency incident by ID",
)
async def get_emergency(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> EmergencyResponse:
    """Retrieve details for a specific emergency incident."""
    stmt = (
        select(Emergency)
        .options(
            selectinload(Emergency.assigned_ambulance),
            selectinload(Emergency.confirmed_hospital),
        )
        .where(Emergency.id == emergency_id)
    )
    result = await session.execute(stmt)
    emergency = result.scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    await _check_emergency_access(emergency, current_user, session)
    return _build_emergency_response(emergency)


@router.patch(
    "/{emergency_id}/patient",
    response_model=EmergencyResponse,
    summary="Update patient information",
)
async def update_patient_info(
    emergency_id: uuid.UUID,
    payload: EmergencyPatientUpdate,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> EmergencyResponse:
    """Update patient observations for an emergency."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    result = await session.execute(stmt)
    emergency = result.scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    _check_emergency_update_permission(emergency, current_user)

    emergency.patient_info = payload.patient_info
    if "condition_description" in payload.patient_info and payload.patient_info["condition_description"]:
        emergency.incident_description = str(payload.patient_info["condition_description"])
    emergency.updated_at = datetime.now(timezone.utc)

    history_entry = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="PATIENT_UPDATE",
        details={"updated_keys": list(payload.patient_info.keys())},
    )
    session.add(history_entry)

    await session.commit()
    await session.refresh(emergency)

    logger.info("Patient info updated for emergency %s by user %s", emergency.id, current_user.id)
    return _build_emergency_response(emergency)


@router.patch(
    "/{emergency_id}/location",
    response_model=EmergencyResponse,
    summary="Update incident coordinates",
)
async def update_location(
    emergency_id: uuid.UUID,
    payload: EmergencyLocationUpdate,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> EmergencyResponse:
    """Update scene coordinates and location capture timestamp."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    result = await session.execute(stmt)
    emergency = result.scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    _check_emergency_update_permission(emergency, current_user)

    captured_at = payload.location_captured_at or datetime.now(timezone.utc)
    emergency.incident_latitude = payload.incident_latitude
    emergency.incident_longitude = payload.incident_longitude
    emergency.location_captured_at = captured_at
    emergency.updated_at = datetime.now(timezone.utc)

    history_entry = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="LOCATION_UPDATE",
        details={
            "latitude": payload.incident_latitude,
            "longitude": payload.incident_longitude,
            "captured_at": captured_at.isoformat(),
        },
    )
    session.add(history_entry)

    await session.commit()
    await session.refresh(emergency)

    # Emit Socket.IO location update event AFTER commit
    await notify_emergency_location_updated(
        emergency_id=emergency.id,
        incident_latitude=emergency.incident_latitude,
        incident_longitude=emergency.incident_longitude,
        location_captured_at=emergency.location_captured_at.isoformat() if emergency.location_captured_at else None,
        ambulance_id=emergency.assigned_ambulance_id,
        hospital_id=emergency.confirmed_hospital_id,
    )

    logger.info("Location updated for emergency %s by user %s", emergency.id, current_user.id)
    return _build_emergency_response(emergency)


@router.patch(
    "/{emergency_id}/status",
    response_model=EmergencyResponse,
    summary="Transition emergency status",
)
async def update_status(
    emergency_id: uuid.UUID,
    payload: EmergencyStatusUpdate,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> EmergencyResponse:
    """Transition emergency lifecycle status following validated transition rules."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    result = await session.execute(stmt)
    emergency = result.scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    _check_emergency_update_permission(emergency, current_user)

    current_status = emergency.status
    target_status = payload.status

    # Idempotent no-op: retrying a transition already in effect must not fail.
    if target_status == current_status:
        logger.info(
            "No-op status transition for emergency %s (already %s)",
            emergency.id,
            current_status.value,
        )
        return _build_emergency_response(emergency)

    if not can_transition(current_status, target_status):
        allowed = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())
        allowed_names = sorted(s.value for s in allowed)
        logger.warning(
            "Invalid status transition requested for %s: %s -> %s",
            emergency.id,
            current_status.value,
            target_status.value,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Invalid transition from '{current_status.value}' to '{target_status.value}'. "
                f"Allowed target states: {allowed_names or 'None (terminal state)'}."
            ),
        )

    emergency.status = target_status
    emergency.updated_at = datetime.now(timezone.utc)

    history_entry = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="STATUS_CHANGE",
        previous_status=current_status.value,
        new_status=target_status.value,
        details={"reason": payload.reason} if payload.reason else None,
    )
    session.add(history_entry)

    await session.commit()
    await session.refresh(emergency)

    # Emit Socket.IO status updated event AFTER commit
    await notify_emergency_status_updated(
        emergency_id=emergency.id,
        new_status=target_status.value,
        ambulance_id=emergency.assigned_ambulance_id,
        hospital_id=emergency.confirmed_hospital_id,
    )

    logger.info(
        "Status transitioned for emergency %s: %s -> %s by user %s",
        emergency.id,
        current_status.value,
        target_status.value,
        current_user.id,
    )
    return _build_emergency_response(emergency)


@router.get(
    "/{emergency_id}/history",
    response_model=list[EmergencyHistoryResponse],
    summary="Retrieve audit and lifecycle history",
)
async def get_emergency_history(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> list[EmergencyHistoryResponse]:
    """Retrieve chronological audit trail of state changes and modifications."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    result = await session.execute(stmt)
    emergency = result.scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    await _check_emergency_access(emergency, current_user, session)

    hist_stmt = (
        select(EmergencyHistory)
        .where(EmergencyHistory.emergency_id == emergency_id)
        .order_by(EmergencyHistory.created_at.asc())
    )
    hist_result = await session.execute(hist_stmt)
    entries = list(hist_result.scalars().all())

    return [EmergencyHistoryResponse.model_validate(h) for h in entries]


# ── Phase 3: Hospital Matching & Dispatch ───────────────────────


@router.post(
    "/{emergency_id}/match-hospitals",
    response_model=HospitalMatchResponse,
    summary="Trigger rules-based hospital matching and dispatch admission requests",
)
async def match_and_dispatch_hospitals(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> HospitalMatchResponse:
    """Evaluate and rank eligible registered hospitals using deterministic rules-based matching.

    Creates persistent HospitalRequest records and notifies receiving hospital dashboards via Socket.IO.
    """
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    result = await session.execute(stmt)
    emergency = result.scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    _check_emergency_update_permission(emergency, current_user)

    if emergency.confirmed_hospital_id is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Emergency already has a confirmed destination hospital.",
        )

    settings = get_settings()

    # Run deterministic matching
    candidates = await HospitalMatchingService.match_hospitals(
        session=session,
        emergency=emergency,
        max_candidates=settings.HOSPITAL_MATCH_MAX_CANDIDATES,
        search_radius_km=settings.HOSPITAL_MATCH_SEARCH_RADIUS_KM,
    )

    now = datetime.now(timezone.utc)
    deadline = now + timedelta(seconds=settings.HOSPITAL_RESPONSE_TIMEOUT_SECONDS)

    candidate_responses: list[HospitalMatchCandidateResponse] = []
    created_count = 0

    if not candidates:
        # No eligible hospitals within radius -> transition to ESCALATION_REQUIRED
        emergency.status = EmergencyStatus.ESCALATION_REQUIRED
        emergency.updated_at = now

        hist = EmergencyHistory(
            emergency_id=emergency.id,
            actor_user_id=current_user.id,
            event_type="MATCHING_FAILED",
            previous_status=emergency.status.value,
            new_status=EmergencyStatus.ESCALATION_REQUIRED.value,
            details={"reason": "No eligible registered hospitals found within search radius"},
        )
        session.add(hist)
        await session.commit()

        await notify_emergency_status_updated(
            emergency_id=emergency.id,
            new_status=EmergencyStatus.ESCALATION_REQUIRED.value,
            ambulance_id=emergency.assigned_ambulance_id,
        )

        return HospitalMatchResponse(
            emergency_id=emergency.id,
            candidates=[],
            requests_created=0,
        )

    # Eligible hospitals found -> transition to ACCEPTANCE_PENDING
    old_status = emergency.status
    emergency.status = EmergencyStatus.ACCEPTANCE_PENDING
    emergency.updated_at = now

    hist_dispatch = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="DISPATCH_REQUESTS_SENT",
        previous_status=old_status.value,
        new_status=EmergencyStatus.ACCEPTANCE_PENDING.value,
        details={"candidate_count": len(candidates)},
    )
    session.add(hist_dispatch)

    # Persist durable hospital request records
    created_requests: list[HospitalRequest] = []
    for cand in candidates:
        candidate_responses.append(
            HospitalMatchCandidateResponse(
                hospital_id=cand.hospital_id,
                hospital_name=cand.hospital_name,
                distance_km=cand.distance_km,
                composite_score=cand.composite_score,
                capability_score=cand.capability_score,
                availability_score=cand.availability_score,
                proximity_score=cand.proximity_score,
                matched_capabilities=cand.matched_capabilities,
                availability_status=cand.availability_status,
                explanation=cand.explanation,
            )
        )

        # Check if a pending or accepted request already exists for this hospital
        chk_stmt = select(HospitalRequest).where(
            HospitalRequest.emergency_id == emergency.id,
            HospitalRequest.hospital_id == cand.hospital_id,
            HospitalRequest.status.in_(
                [
                    HospitalRequestStatus.PENDING,
                    HospitalRequestStatus.ACCEPTED,
                ]
            ),
        )
        existing = (await session.execute(chk_stmt)).scalar_one_or_none()

        if existing is None:
            new_req = HospitalRequest(
                emergency_id=emergency.id,
                hospital_id=cand.hospital_id,
                status=HospitalRequestStatus.PENDING,
                response_deadline=deadline,
            )
            session.add(new_req)
            created_requests.append(new_req)
            created_count += 1

    await session.commit()

    # Emit Socket.IO events after commit
    for req in created_requests:
        await notify_hospital_request_created(
            hospital_id=req.hospital_id,
            request_id=req.id,
            emergency_id=emergency.id,
            incident_type=emergency.incident_type,
            response_deadline=deadline.isoformat(),
        )

    await notify_emergency_status_updated(
        emergency_id=emergency.id,
        new_status=EmergencyStatus.ACCEPTANCE_PENDING.value,
        ambulance_id=emergency.assigned_ambulance_id,
    )

    logger.info(
        "Hospital matching completed for %s: %d candidates, %d requests dispatched",
        emergency.id,
        len(candidates),
        created_count,
    )

    return HospitalMatchResponse(
        emergency_id=emergency.id,
        candidates=candidate_responses,
        requests_created=created_count,
    )


@router.get(
    "/{emergency_id}/requests",
    response_model=list[HospitalRequestResponse],
    summary="List admission requests dispatched for an emergency",
)
async def get_emergency_requests(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> list[HospitalRequestResponse]:
    """Retrieve all hospital requests generated for this emergency incident."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    await _check_emergency_access(emergency, current_user, session)

    req_stmt = (
        select(HospitalRequest)
        .where(HospitalRequest.emergency_id == emergency_id)
        .order_by(HospitalRequest.created_at.desc())
    )
    requests = list((await session.execute(req_stmt)).scalars().all())

    return [HospitalRequestResponse.model_validate(r) for r in requests]


@router.get(
    "/{emergency_id}/assignment",
    response_model=ConfirmedAssignmentResponse,
    summary="Retrieve confirmed hospital assignment for an emergency",
)
@router.get(
    "/{emergency_id}/destination",
    response_model=None,
    summary="Retrieve confirmed hospital destination for an emergency (full details)",
    include_in_schema=True,
)
async def get_emergency_assignment(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any] | ConfirmedAssignmentResponse:
    """Retrieve the authoritative confirmed destination hospital with full details."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    await _check_emergency_access(emergency, current_user, session)

    # For /assignment route: return lightweight ConfirmedAssignmentResponse
    # For /destination route: return full hospital object the mobile app needs
    hospital_name: str | None = None
    hospital_full: Hospital | None = None
    if emergency.confirmed_hospital_id:
        h_stmt = select(Hospital).where(Hospital.id == emergency.confirmed_hospital_id)
        hospital_full = (await session.execute(h_stmt)).scalar_one_or_none()
        if hospital_full:
            hospital_name = hospital_full.name

    # Return full hospital details so mobile can show name, address, contact, navigation
    if hospital_full:
        return {
            "id": str(hospital_full.id),
            "name": hospital_full.name,
            "registration_identifier": hospital_full.registration_identifier,
            "address": hospital_full.address,
            "latitude": hospital_full.latitude,
            "longitude": hospital_full.longitude,
            "contact_number": hospital_full.contact_number,
            "capabilities": hospital_full.capabilities or [],
            "reported_availability": hospital_full.reported_availability or {},
            "availability_updated_at": hospital_full.availability_updated_at.isoformat() if hospital_full.availability_updated_at else None,
            "created_at": hospital_full.created_at.isoformat(),
            "updated_at": hospital_full.updated_at.isoformat(),
            # Extra fields for context
            "emergency_id": str(emergency.id),
            "confirmed_hospital_id": str(emergency.confirmed_hospital_id),
            "confirmed_hospital_name": hospital_name,
            "status": emergency.status.value,
        }

    return ConfirmedAssignmentResponse(
        emergency_id=emergency.id,
        confirmed_hospital_id=emergency.confirmed_hospital_id,
        confirmed_hospital_name=hospital_name,
        status=emergency.status.value,
    )


class DirectTranscriptionResponse(BaseModel):
    transcription_id: str
    transcript: str
    transcription_text: str
    language: str | None = None
    processing_status: str


@router.post(
    "/transcribe-audio",
    response_model=DirectTranscriptionResponse,
    summary="Directly transcribe speech audio with ElevenLabs before emergency dispatch",
)
async def transcribe_audio_direct(
    file: UploadFile | None = File(None),
    current_user: User = Depends(get_current_user),
) -> DirectTranscriptionResponse:
    """Directly transcribe speech audio into clinical text without requiring an emergency ID."""
    audio_bytes: bytes = b""
    filename = "recording.mp3"
    content_type = "audio/mpeg"

    if file is not None and file.filename:
        audio_bytes = await file.read()
        filename = file.filename or "recording.wav"
        content_type = file.content_type or "audio/wav"

    if not audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No microphone audio file received for transcription.",
        )

    try:
        validate_audio_file(filename, content_type, len(audio_bytes))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from None

    result = await transcribe_audio_file(audio_bytes, filename, content_type)

    return DirectTranscriptionResponse(
        transcription_id=result["transcription_id"],
        transcript=result["transcript"],
        transcription_text=result["transcript"],
        language=result.get("language"),
        processing_status=result["processing_status"],
    )


@router.post(
    "/{emergency_id}/transcription",
    response_model=TranscriptionResponse,
    summary="Transcribe emergency radio/voice audio with ElevenLabs",
)
async def transcribe_emergency_audio(
    emergency_id: uuid.UUID,
    file: UploadFile | None = File(None),
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> TranscriptionResponse:
    """Upload and transcribe scene audio recording. Non-blocking to dispatch."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    _check_emergency_update_permission(emergency, current_user)

    audio_bytes: bytes = b""
    filename = "recording.mp3"
    content_type = "audio/mpeg"

    if file is not None and file.filename:
        audio_bytes = await file.read()
        filename = file.filename or "recording.wav"
        content_type = file.content_type or "audio/wav"

    if not audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No microphone audio file received for transcription.",
        )

    try:
        validate_audio_file(filename, content_type, len(audio_bytes))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from None

    # Transcribe via ElevenLabs service
    result = await transcribe_audio_file(audio_bytes, filename, content_type)

    # Persist transcript metadata on emergency
    emergency.transcription = {
        "transcription_id": result["transcription_id"],
        "transcript": result["transcript"],
        "language": result["language"],
        "status": result["processing_status"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    # Auto-populate patient_info and incident_description with the transcription
    if result["transcript"]:
        pinfo = dict(emergency.patient_info or {})
        pinfo["condition_description"] = result["transcript"]
        emergency.patient_info = pinfo
        emergency.incident_description = result["transcript"]

        # Auto-update SBAR handover summary draft
        try:
            context = {
                "incident_type": emergency.incident_type,
                "incident_description": result["transcript"],
                "patient_info": emergency.patient_info,
                "status": emergency.status.value,
                "incident_latitude": emergency.incident_latitude,
                "incident_longitude": emergency.incident_longitude,
            }
            handover = await generate_handover(context)
            emergency.handover_summary = handover.model_dump()
        except Exception as e:
            logger.warning("Could not auto-generate handover summary from audio transcript: %s", e)

    emergency.updated_at = datetime.now(timezone.utc)

    history_entry = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="AUDIO_TRANSCRIBED",
        details={
            "transcription_id": result["transcription_id"],
            "status": result["processing_status"],
        },
    )
    session.add(history_entry)

    await session.commit()

    return TranscriptionResponse(
        transcription_id=result["transcription_id"],
        emergency_id=emergency.id,
        transcript=result["transcript"],
        language=result["language"],
        processing_status=result["processing_status"],
    )


@router.post(
    "/{emergency_id}/ai/extract",
    response_model=ObservationExtractionResponse,
    summary="Extract structured clinical observations with Groq AI",
)
async def extract_emergency_observations(
    emergency_id: uuid.UUID,
    payload: ExtractionRequest | None = None,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> ObservationExtractionResponse:
    """Convert raw text or scene description into validated structured observations."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    await _check_emergency_access(emergency, current_user, session)

    # Determine input text source
    source_text: str = ""
    if payload and payload.text:
        source_text = payload.text
    elif emergency.transcription and emergency.transcription.get("transcript"):
        source_text = emergency.transcription["transcript"]
    elif emergency.incident_description:
        source_text = emergency.incident_description
    else:
        source_text = f"Incident: {emergency.incident_type}"

    extraction = await extract_observations(source_text)

    # Store extracted observations for review
    if emergency.ai_extractions is None:
        emergency.ai_extractions = []
    emergency.ai_extractions.append(extraction.model_dump())
    emergency.updated_at = datetime.now(timezone.utc)

    await session.commit()

    return ObservationExtractionResponse.model_validate(extraction.model_dump())


@router.post(
    "/{emergency_id}/ai/handover-summary",
    response_model=HandoverSummaryResponse,
    summary="Generate clinical handover summary draft with Groq AI",
)
async def generate_emergency_handover_summary(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> HandoverSummaryResponse:
    """Generate concise clinical handover draft for receiving hospital staff."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    await _check_emergency_access(emergency, current_user, session)

    context = {
        "incident_type": emergency.incident_type,
        "incident_description": emergency.incident_description,
        "patient_info": emergency.patient_info,
        "status": emergency.status.value,
        "incident_latitude": emergency.incident_latitude,
        "incident_longitude": emergency.incident_longitude,
    }

    handover = await generate_handover(context)

    emergency.handover_summary = handover.model_dump()
    emergency.updated_at = datetime.now(timezone.utc)

    await session.commit()

    return HandoverSummaryResponse.model_validate(handover.model_dump())


@router.post(
    "/{emergency_id}/ai/first-aid",
    response_model=FirstAidGuidanceResponse,
    summary="Retrieve constrained first-aid supportive guidance from approved protocols",
)
async def get_emergency_first_aid_guidance(
    emergency_id: uuid.UUID,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> FirstAidGuidanceResponse:
    """Get supportive scene first-aid guidance constrained strictly by approved protocols."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    await _check_emergency_access(emergency, current_user, session)

    context_text = " ".join(filter(None, [
        emergency.incident_type,
        emergency.incident_description,
        (emergency.patient_info or {}).get("condition_description", ""),
        (emergency.transcription or {}).get("transcript", ""),
        (emergency.transcription or {}).get("transcription_text", ""),
    ]))

    # Build a richer patient context for the AI
    patient_context_parts = []
    if emergency.incident_description:
        patient_context_parts.append(f"Incident: {emergency.incident_description}")
    cond = (emergency.patient_info or {}).get("condition_description", "")
    if cond:
        patient_context_parts.append(f"Patient condition: {cond}")
    transcript = (emergency.transcription or {}).get("transcript", "") or (emergency.transcription or {}).get("transcription_text", "")
    if transcript:
        patient_context_parts.append(f"Crew voice report: {transcript}")

    patient_context = ". ".join(patient_context_parts)

    guidance = await generate_first_aid(
        incident_type=context_text or emergency.incident_type,
        patient_context=patient_context,
    )
    return FirstAidGuidanceResponse.model_validate(guidance.model_dump())


@router.post(
    "/{emergency_id}/ai/verify-extractions",
    response_model=EmergencyResponse,
    summary="Review and verify AI-extracted clinical observations by attending crew",
)
async def verify_emergency_extractions(
    emergency_id: uuid.UUID,
    payload: ExtractionVerificationRequest,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> EmergencyResponse:
    """Promote AI-extracted observations to verified patient record after crew review."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    _check_emergency_update_permission(emergency, current_user)

    now = datetime.now(timezone.utc)
    updated_info = dict(emergency.patient_info or {})
    updated_info.update(payload.verified_patient_info)
    if payload.crew_notes:
        updated_info["crew_review_notes"] = payload.crew_notes
    updated_info["observations_verified_by_crew"] = True
    updated_info["verified_at"] = now.isoformat()
    emergency.patient_info = updated_info

    # Mark extractions as reviewed
    if emergency.ai_extractions:
        for ext in emergency.ai_extractions:
            ext["reviewed_by_crew"] = True
            ext["reviewed_at"] = now.isoformat()

    emergency.updated_at = now

    hist = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="OBSERVATIONS_VERIFIED",
        details={
            "verified_fields": list(payload.verified_patient_info.keys()),
            "crew_notes": payload.crew_notes,
        },
    )
    session.add(hist)

    await session.commit()
    await session.refresh(emergency)

    logger.info("Crew verified AI extractions for emergency: %s", emergency.id)
    return _build_emergency_response(emergency)


@router.post(
    "/{emergency_id}/handover/confirm",
    response_model=HandoverSummaryResponse,
    summary="Confirm and approve clinical handover summary by attending crew",
)
async def confirm_handover_summary(
    emergency_id: uuid.UUID,
    payload: HandoverConfirmationRequest,
    session: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
) -> HandoverSummaryResponse:
    """Attending crew reviews, edits, and approves clinical handover summary for receiving hospital."""
    stmt = select(Emergency).where(Emergency.id == emergency_id)
    emergency = (await session.execute(stmt)).scalar_one_or_none()

    if emergency is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Emergency incident not found.",
        )

    _check_emergency_update_permission(emergency, current_user)

    if not emergency.handover_summary:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No handover summary exists to confirm. Generate handover draft first.",
        )

    now = datetime.now(timezone.utc)
    summary_data = dict(emergency.handover_summary)
    summary_data["review_status"] = "CONFIRMED_BY_CREW" if payload.approved else "REJECTED_BY_CREW"
    summary_data["confirmed_at"] = now.isoformat()
    summary_data["confirmed_by_id"] = str(current_user.id)
    if payload.crew_notes:
        summary_data["crew_notes"] = payload.crew_notes

    # Finalize the incident lifecycle: completing patient handover concludes the mission.
    # Without this transition the emergency remains in a non-terminal state and keeps
    # surfacing as "active" on ambulance fleets even after delivery.
    current_status = emergency.status
    if current_status not in (EmergencyStatus.HANDOVER_COMPLETED, EmergencyStatus.CANCELLED):
        if not can_transition(current_status, EmergencyStatus.HANDOVER_COMPLETED):
            logger.info(
                "Forcing terminal HANDOVER_COMPLETED for emergency %s from %s during confirm",
                emergency.id,
                current_status.value,
            )
        emergency.status = EmergencyStatus.HANDOVER_COMPLETED
        history_transition = EmergencyHistory(
            emergency_id=emergency.id,
            actor_user_id=current_user.id,
            event_type="STATUS_CHANGE",
            previous_status=current_status.value,
            new_status=EmergencyStatus.HANDOVER_COMPLETED.value,
            details={"reason": "Patient handover confirmed by attending crew"},
        )
        session.add(history_transition)

    emergency.handover_summary = summary_data
    emergency.updated_at = now

    hist = EmergencyHistory(
        emergency_id=emergency.id,
        actor_user_id=current_user.id,
        event_type="HANDOVER_SUMMARY_CONFIRMED",
        details={
            "approved": payload.approved,
            "crew_notes": payload.crew_notes,
        },
    )
    session.add(hist)

    await session.commit()

    # Emit real-time status update & handover confirmation after commit
    await notify_emergency_status_updated(
        emergency_id=emergency.id,
        new_status=EmergencyStatus.HANDOVER_COMPLETED.value,
        ambulance_id=emergency.assigned_ambulance_id,
        hospital_id=emergency.confirmed_hospital_id,
    )
    await notify_handover_confirmed(
        emergency_id=emergency.id,
        review_status=summary_data["review_status"],
        handover_summary=summary_data,
        ambulance_id=emergency.assigned_ambulance_id,
        hospital_id=emergency.confirmed_hospital_id,
    )

    return HandoverSummaryResponse.model_validate(summary_data)

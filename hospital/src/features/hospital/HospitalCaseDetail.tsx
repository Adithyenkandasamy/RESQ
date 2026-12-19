import React from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { StatusBadge } from "../../components/StatusBadge";
import { SkeletonCard } from "../../components/Skeleton";
import { getEmergency, getEmergencyHistory, getEmergencyTracking } from "../../api/emergencies";

const HANDOVER_FIELDS: Record<string, string> = {
  situation: "Situation",
  incident_overview: "Incident overview",
  background: "Background",
  reported_symptoms_and_injuries: "Symptoms and injuries",
  assessment: "Field assessment",
  recorded_vital_signs: "Vital signs",
  actions_taken: "Care provided",
  recommendation: "Handover recommendation",
  crew_notes: "Crew notes",
};

const HANDOVER_METADATA = new Set([
  "summary_id", "is_ai_generated", "model_used", "review_status", "confirmed_at",
  "confirmed_by_id", "critical_unknowns",
]);

function humanizeLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function readableValue(value: unknown): string {
  if (value == null || value === "") return "Not recorded";
  if (Array.isArray(value)) return value.length ? value.map(String).join(" · ") : "Not recorded";
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return entries.length ? entries.map(([key, item]) => `${humanizeLabel(key)}: ${readableValue(item)}`).join("\n") : "Not recorded";
  }
  return String(value);
}

function readableEventDetails(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return readableValue(value);
  const safeEntries = Object.entries(value as Record<string, unknown>)
    .filter(([key, item]) => item != null && !/(^|_)(id|user_id|hospital_id|ambulance_id)$/i.test(key));
  return safeEntries.length
    ? safeEntries.map(([key, item]) => `${humanizeLabel(key)}: ${readableValue(item)}`).join(" · ")
    : "";
}

function formatReviewStatus(value: unknown): string {
  if (value === "CONFIRMED_BY_CREW") return "AI prepared · reviewed by crew";
  if (value === "REJECTED_BY_CREW") return "Crew review requested changes";
  return "AI draft · awaiting crew review";
}

export function HospitalCaseDetail() {
  const { id } = useParams<{ id: string }>();

  const {
    data: emergency,
    isLoading: loadingEmergency,
    refetch: refetchEmergency,
  } = useQuery({
    queryKey: ["emergency-detail", id],
    queryFn: () => getEmergency(id!),
    enabled: Boolean(id),
  });

  const { data: history = [], isLoading: loadingHistory } = useQuery({
    queryKey: ["emergency-history", id],
    queryFn: () => getEmergencyHistory(id!),
    enabled: Boolean(id),
  });

  const { data: tracking } = useQuery({
    queryKey: ["emergency-tracking", id],
    queryFn: () => getEmergencyTracking(id!),
    enabled: Boolean(id),
    refetchInterval: 10_000,
    retry: false,
  });

  if (loadingEmergency) {
    return (
      <AppShell pageTitle="Case Details">
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </AppShell>
    );
  }

  if (!emergency) {
    return (
      <AppShell pageTitle="Case Not Found">
        <div className="rounded-lg border border-outline-variant bg-white p-10 text-center">
          <h2 className="text-base font-bold text-navy">Emergency Case Not Found</h2>
          <p className="mt-1 text-xs text-navy-secondary">The requested emergency case record does not exist.</p>
          <Link to="/hospital/cases" className="mt-4 inline-block text-xs font-semibold text-primary underline">
            ← Return to Cases
          </Link>
        </div>
      </AppShell>
    );
  }

  const patientInfo = emergency.patient_info || {};
  const conditionNotes =
    (patientInfo as any)?.condition_description ||
    emergency.incident_description ||
    "No field condition notes provided.";
  const transcript = (emergency.transcription as any)?.transcript;
  const extractions = emergency.ai_extractions || [];
  const handoverSummary = emergency.handover_summary || (patientInfo as any)?.handover_summary;
  const handoverEntries = handoverSummary && typeof handoverSummary === "object"
    ? Object.entries(handoverSummary).filter(([key, value]) => HANDOVER_FIELDS[key.toLowerCase()] && !HANDOVER_METADATA.has(key.toLowerCase()) && value != null && value !== "")
    : [];
  const locationUpdatedAt = tracking?.assigned_ambulance?.location_updated_at;
  const ambulanceLocationFresh = Boolean(locationUpdatedAt && Date.now() - new Date(locationUpdatedAt).getTime() <= 5 * 60_000);

  return (
    <AppShell pageTitle={`Case #${emergency.id.slice(0, 8)}`}>
      <div className="space-y-6">
        {/* Back Link & Header */}
        <div>
          <Link
            to="/hospital/cases"
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline mb-2"
          >
            ← Back to All Cases
          </Link>
          <PageHeader
            title={`Incident #${emergency.id.slice(0, 8)} • ${emergency.incident_type}`}
            subtitle={`Registered at ${new Date(emergency.created_at).toLocaleString()}`}
            actions={
              <div className="flex items-center gap-2">
                <StatusBadge type="emergency" status={emergency.status} />
                <button
                  type="button"
                  onClick={() => refetchEmergency()}
                  className="rounded border border-outline-variant bg-white px-2.5 py-1 text-xs font-semibold text-navy hover:bg-surface-container"
                >
                  Refresh
                </button>
              </div>
            }
          />
        </div>

        {/* ── Core Clinical Section: Live Paramedic Patient Condition ── */}
        <div className="rounded-lg border-2 border-[#006194]/40 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-outline-variant pb-3">
            <div className="flex items-center gap-2">
                <span className="flex h-3 w-3 rounded-full bg-[#64748B]" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#006194]">
                Reported Condition & Incident Details
              </h2>
            </div>
            <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-bold text-[#16A34A]">
              Reported data
            </span>
          </div>

          {/* Description Text */}
          <div className="rounded-md bg-[#E0F2FE]/40 p-4 border border-[#006194]/20">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#006194] block mb-1">
              Reported details:
            </span>
            <p className="text-sm font-semibold text-navy leading-relaxed whitespace-pre-wrap">
              {conditionNotes}
            </p>
          </div>

          {/* Live Ambulance Tracking */}
          {tracking?.assigned_ambulance && (
            <div className="rounded-md border border-blue-200 bg-blue-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-blue-600 animate-pulse" />
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-800">
                    Ambulance location — {tracking.assigned_ambulance.registration_identifier}
                  </span>
                </div>
                <span className="rounded-full bg-white border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  {humanizeLabel(tracking.assigned_ambulance.operational_status)} · {ambulanceLocationFresh ? "GPS recent" : "GPS stale"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-navy">
                <div>
                  <span className="text-navy-secondary block">Coordinates</span>
                  <span className="font-mono font-semibold">
                    {tracking.assigned_ambulance.latitude != null &&
                    tracking.assigned_ambulance.longitude != null
                      ? `${tracking.assigned_ambulance.latitude.toFixed(5)}, ${tracking.assigned_ambulance.longitude.toFixed(5)}`
                      : "Awaiting GPS signal"}
                  </span>
                </div>
                <div>
                  <span className="text-navy-secondary block">Distance to Scene</span>
                  <span className="font-semibold">
                    {tracking.assigned_ambulance.distance_km != null
                      ? `${tracking.assigned_ambulance.distance_km} km`
                      : "—"}
                  </span>
                </div>
                <div>
                  <span className="text-navy-secondary block">Last GPS Update</span>
                  <span className="font-medium">
                    {tracking.assigned_ambulance.location_updated_at
                      ? new Date(tracking.assigned_ambulance.location_updated_at).toLocaleTimeString()
                      : "—"}
                  </span>
                </div>
              </div>
              {tracking.assigned_ambulance.latitude != null &&
                tracking.assigned_ambulance.longitude != null && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${tracking.assigned_ambulance.latitude},${tracking.assigned_ambulance.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Track Live Location in Google Maps →
                  </a>
                )}
            </div>
          )}

          {/* Patient & Scene Photos Gallery */}
          {(() => {
            const rawImages: string[] = Array.isArray((patientInfo as any)?.images)
              ? (patientInfo as any).images
              : [];
            const single = (patientInfo as any)?.image_url;
            const gallery = single && !rawImages.includes(single) ? [single, ...rawImages] : rawImages;
            if (gallery.length === 0) return null;
            return (
              <div className="rounded-md border border-outline-variant bg-surface p-3">
                <span className="text-xs font-bold text-navy block mb-2">
                  Patient & Scene Photographs ({gallery.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {gallery.map((src, idx) => (
                    <a
                      key={idx}
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-md border border-outline-variant bg-black/5"
                    >
                      <img
                        src={src}
                        alt={`Scene or patient photograph ${idx + 1}`}
                        className="h-56 w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Audio Transcript (ElevenLabs) */}
          {transcript && (
            <div className="rounded-md bg-surface p-3.5 border border-outline-variant">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-navy flex items-center gap-1.5">
                  <span>🎙️ Voice Audio Transcript</span>
                </span>
                <span className="text-[10px] text-amber-700 font-medium">Machine transcription · verify before use</span>
              </div>
              <p className="text-xs italic text-navy/90 leading-relaxed">
                "{transcript}"
              </p>
            </div>
          )}

          {/* Structured Clinical Observations (Groq NLP) */}
          {extractions.length > 0 && (
            <div>
              <span className="text-xs font-bold text-navy block mb-2">
                AI-suggested observations · verify with the crew:
              </span>
              <div className="flex flex-wrap gap-2">
                {extractions.map((item: any, idx: number) => (
                  <div
                    key={idx}
                    className="rounded-md border border-outline-variant bg-white px-3 py-1 text-xs shadow-2xs"
                  >
                    <span className="text-navy-secondary text-[11px] font-medium mr-1.5">
                      {item.entity_type || item.category || "Observation"}:
                    </span>
                    <strong className="text-navy">{item.extracted_value || item.value || item.name}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Handover Clinical Summary (SBAR) ── */}
        {handoverEntries.length > 0 && (
          <div className="rounded-lg border border-outline-variant bg-white p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-navy">Crew Handover Summary</h3>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                {formatReviewStatus((handoverSummary as Record<string, unknown>).review_status)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {handoverEntries.map(([key, val]) => (
                  <div key={key} className="rounded bg-surface p-3 border border-outline-variant">
                    <span className="font-bold text-primary block mb-1">{HANDOVER_FIELDS[key.toLowerCase()] || humanizeLabel(key)}</span>
                    <p className="text-navy break-words whitespace-pre-wrap">{readableValue(val)}</p>
                  </div>
                ))}
            </div>
            {!!(handoverSummary as Record<string, unknown>).critical_unknowns && (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs">
                <p className="font-semibold text-amber-900">Information not recorded</p>
                <p className="mt-1 text-amber-900">{readableValue((handoverSummary as Record<string, unknown>).critical_unknowns)}</p>
              </div>
            )}
          </div>
        )}

        {/* ── Distinct Location Separation Card ── */}
        <div className="rounded-lg border border-outline-variant bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-navy">
            Emergency Dispatch Locations & Telemetry
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {/* 1. Incident Location */}
            <div className="rounded border border-outline-variant bg-surface p-3">
              <span className="font-semibold text-navy-secondary block mb-1">A. Incident Scene</span>
              <p className="font-medium text-navy">
                {emergency.incident_latitude != null && emergency.incident_longitude != null
                  ? `Lat: ${emergency.incident_latitude.toFixed(5)}, Lng: ${emergency.incident_longitude.toFixed(5)}`
                  : "Coordinates not recorded (text description used)"}
              </p>
              <span className="text-[10px] text-navy-secondary block mt-1">
                Reported incident location
              </span>
            </div>

            {/* 2. Ambulance Location */}
            <div className="rounded border border-outline-variant bg-surface p-3">
              <span className="font-semibold text-navy-secondary block mb-1">B. Ambulance GPS</span>
              {tracking?.assigned_ambulance ? (
                <>
                  <p className="font-medium text-navy">
                    {tracking.assigned_ambulance.registration_identifier}:{" "}
                    {tracking.assigned_ambulance.latitude != null &&
                    tracking.assigned_ambulance.longitude != null
                      ? `Lat: ${tracking.assigned_ambulance.latitude.toFixed(5)}, Lng: ${tracking.assigned_ambulance.longitude.toFixed(5)}`
                      : "Awaiting GPS signal"}
                  </p>
                  <span className="text-[10px] text-navy-secondary block mt-1">
                    Last Telemetry:{" "}
                    {tracking.assigned_ambulance.location_updated_at
                      ? new Date(tracking.assigned_ambulance.location_updated_at).toLocaleTimeString()
                      : "Not reported yet"}
                  </span>
                </>
              ) : (
                <>
                  <p className="font-medium text-amber-700">No ambulance assigned yet</p>
                  <span className="text-[10px] text-navy-secondary block mt-1">
                    Waiting for an ambulance crew to accept dispatch
                  </span>
                </>
              )}
            </div>

            {/* 3. Hospital Destination */}
            <div className="rounded border border-outline-variant bg-surface p-3">
              <span className="font-semibold text-navy-secondary block mb-1">Receiving Hospital</span>
              <p className="font-medium text-navy">
                {emergency.hospital_name || "Hospital name unavailable"}
              </p>
              {emergency.hospital_latitude != null && emergency.hospital_longitude != null ? (
                <>
                  <p className="mt-1 text-[11px] font-mono text-navy-secondary">
                    Pin: {emergency.hospital_latitude.toFixed(6)}, {emergency.hospital_longitude.toFixed(6)}
                  </p>
                  <a
                    className="mt-2 inline-flex rounded bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700"
                    href={`https://www.google.com/maps/search/?api=1&query=${emergency.hospital_latitude},${emergency.hospital_longitude}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Check hospital pin on map
                  </a>
                  <span className="text-[10px] text-[#15803D] block mt-1">Hospital assigned · pin available</span>
                </>
              ) : (
                <span className="text-[10px] text-amber-800 block mt-1">
                  Hospital assigned, but destination coordinates are unavailable. Confirm the facility pin before dispatch.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── Audit Trail & History Timeline ── */}
        <div className="rounded-lg border border-outline-variant bg-white p-5 shadow-sm space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-navy">
            Case Activity ({history.length} events)
          </h3>
          {loadingHistory ? (
            <p className="text-xs text-navy-secondary">Loading history...</p>
          ) : history.length === 0 ? (
            <p className="text-xs text-navy-secondary">No recorded history events.</p>
          ) : (
            <div className="space-y-2 border-l-2 border-primary/30 pl-4 text-xs">
              {history.map((ev: any) => (
                <div key={ev.id} className="relative py-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-navy">{humanizeLabel(ev.event_type)}</span>
                    <span className="text-[11px] text-navy-secondary">
                      {new Date(ev.created_at).toLocaleTimeString()}
                    </span>
                  </div>
                  {ev.new_status && (
                    <span className="text-navy-secondary block">
                      Status: {humanizeLabel(ev.previous_status || "INITIAL")} → {humanizeLabel(ev.new_status)}
                    </span>
                  )}
                  {ev.details && readableEventDetails(ev.details) && (
                    <p className="text-[11px] text-navy-secondary italic mt-0.5">
                      {readableEventDetails(ev.details)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}

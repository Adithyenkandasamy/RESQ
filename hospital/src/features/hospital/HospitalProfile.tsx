import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "../../components/AppShell";
import { PageHeader } from "../../components/PageHeader";
import { SkeletonCard } from "../../components/Skeleton";
import { useToast } from "../../components/Toast";
import {
  getMyHospital,
  updateMyHospital,
  updateHospitalAvailability,
} from "../../api/hospitals";
import { MapLocationPicker } from "../../components/MapLocationPicker";

export function HospitalProfile() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  const { data: hospital, isLoading } = useQuery({
    queryKey: ["my-hospital"],
    queryFn: getMyHospital,
  });

  const [operationalStatus, setOperationalStatus] = useState<string>("");
  const [latitude, setLatitude] = useState<number>(20.5937);
  const [longitude, setLongitude] = useState<number>(78.9629);
  const [locationPinConfirmed, setLocationPinConfirmed] = useState(false);

  useEffect(() => {
    if (hospital) {
      setLatitude(hospital.latitude);
      setLongitude(hospital.longitude);
      setLocationPinConfirmed(false);
      const avail = (hospital.reported_availability || {}) as Record<string, any>;
      setOperationalStatus(
        avail.operational_status ||
          (avail.accepting_patients === false
            ? "DIVERTING"
            : avail.accepting_patients === true
              ? "OPEN"
              : ""),
      );
    }
  }, [hospital]);

  const locationMutation = useMutation({
    mutationFn: () => updateMyHospital({ latitude, longitude }),
    onSuccess: () => {
      addToast("Hospital location updated.", "success");
      queryClient.invalidateQueries({ queryKey: ["my-hospital"] });
    },
    onError: (err: any) => {
      addToast(err.message || "Failed to update hospital location.", "error");
    },
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      const existing = (hospital?.reported_availability || {}) as Record<string, any>;
      const removedCapacityFields = new Set([
        "icu_beds_available",
        "icu_beds_total",
        "icu_beds",
        "general_beds_available",
        "general_beds_total",
        "er_beds_available",
        "er_beds",
        "operation_theatres_available",
        "operation_theatres_total",
      ]);
      const reportedDetails = Object.fromEntries(
        Object.entries(existing).filter(([key]) => !removedCapacityFields.has(key)),
      );
      await updateHospitalAvailability({
        reported_availability: {
          ...reportedDetails,
          operational_status: operationalStatus,
          accepting_patients: operationalStatus !== "DIVERTING",
        },
      });
    },
    onSuccess: () => {
      addToast("Hospital intake status updated.", "success");
      queryClient.invalidateQueries({ queryKey: ["my-hospital"] });
    },
    onError: (err: any) => {
      addToast(err.message || "Failed to update hospital profile.", "error");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate();
  };

  return (
    <AppShell pageTitle="Hospital Profile">
      <div className="space-y-6 max-w-4xl">
        <PageHeader
          title={hospital?.name || "Hospital Profile"}
          subtitle="Maintain your facility location and current emergency intake status."
        />

        {isLoading ? (
          <SkeletonCard />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Facility Details (Read-only metadata) */}
            <div className="rounded-lg border border-outline-variant bg-white p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-navy">
                Hospital Identification & Department Status
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="font-semibold text-navy-secondary block">Facility Name</span>
                  <p className="font-bold text-navy mt-0.5">{hospital?.name}</p>
                </div>
                <div>
                  <span className="font-semibold text-navy-secondary block">Accredited Capabilities</span>
                  <p className="font-bold text-navy mt-0.5">{hospital?.capabilities?.join(", ") || "Emergency Care, ICU"}</p>
                </div>
                <div>
                  <span className="font-semibold text-navy-secondary block">Contact Number</span>
                  <p className="font-bold text-navy mt-0.5">{hospital?.contact_number || "Emergency Desk"}</p>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-outline-variant bg-white p-5 shadow-sm space-y-4">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-navy">Hospital Map Location</h2>
                <p className="mt-1 text-xs text-navy-secondary">Correct the facility pin if GPS or the registered coordinates are inaccurate. This location is used for hospital matching.</p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-navy">
                  Latitude
                  <input type="number" step="any" min={-90} max={90} value={Number.isNaN(latitude) ? "" : latitude} onChange={(event) => { setLatitude(event.target.value === "" ? Number.NaN : Number(event.target.value)); setLocationPinConfirmed(false); }} className="mt-1 w-full rounded border border-outline-variant bg-white px-2.5 py-2 font-medium tabular-nums focus:border-primary focus:outline-none" />
                </label>
                <label className="text-xs font-semibold text-navy">
                  Longitude
                  <input type="number" step="any" min={-180} max={180} value={Number.isNaN(longitude) ? "" : longitude} onChange={(event) => { setLongitude(event.target.value === "" ? Number.NaN : Number(event.target.value)); setLocationPinConfirmed(false); }} className="mt-1 w-full rounded border border-outline-variant bg-white px-2.5 py-2 font-medium tabular-nums focus:border-primary focus:outline-none" />
                </label>
              </div>
              <MapLocationPicker latitude={latitude} longitude={longitude} onSelect={(coords) => { setLatitude(Number(coords.latitude.toFixed(6))); setLongitude(Number(coords.longitude.toFixed(6))); setLocationPinConfirmed(true); }} />
              <p className={`text-[11px] font-semibold ${locationPinConfirmed ? "text-emerald-700" : "text-amber-800"}`}>
                {locationPinConfirmed ? "Hospital pin confirmed on map." : "To change the saved location, click the exact hospital entrance on the map."}
              </p>
              <div className="flex justify-end">
                <button type="button" onClick={() => locationMutation.mutate()} disabled={!locationPinConfirmed || locationMutation.isPending || !Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180} className="rounded-md bg-primary px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-hover disabled:opacity-50">
                  {locationMutation.isPending ? "Saving location…" : "Save Hospital Location"}
                </button>
              </div>
            </div>

            {/* Operational Intake Status */}
            <div className="rounded-lg border border-outline-variant bg-white p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-navy">
                Operational Intake Status
              </h2>
              <p className="text-xs text-navy-secondary">
                Report whether your facility can receive emergency patients. This status is self-reported; update it whenever operations change.
              </p>
              <p className="text-[11px] text-navy-secondary">
                {hospital?.availability_updated_at
                  ? `Last reported ${new Date(hospital.availability_updated_at).toLocaleString()}`
                  : "No intake status reported yet. Dispatch will treat availability as unknown until you set it."}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                {[
                  { key: "OPEN", label: "Open", badge: "AVAILABLE", dot: "bg-[#16A34A]", desc: "Accepting inbound emergency patients and ambulances" },
                  { key: "AT_CAPACITY", label: "Limited Capacity", badge: "LIMITED", dot: "bg-[#D97706]", desc: "Accepting critical cases with constrained resources" },
                  { key: "DIVERTING", label: "Temporarily Unavailable", badge: "UNAVAILABLE", dot: "bg-[#ba1a1a]", desc: "Temporarily divert new emergencies to other facilities" },
                ].map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setOperationalStatus(s.key)}
                    className={`flex-1 min-w-[200px] text-left rounded-md p-3.5 border text-xs transition-all ${
                      operationalStatus === s.key
                        ? s.key === "OPEN"
                          ? "border-[#16A34A] bg-[#DCFCE7]/40 text-[#15803D]"
                          : s.key === "AT_CAPACITY"
                          ? "border-[#D97706] bg-[#FEF3C7]/40 text-[#B45309]"
                          : "border-[#ba1a1a] bg-[#FEE2E2]/40 text-[#ba1a1a]"
                        : "border-outline-variant bg-surface text-navy-secondary hover:bg-surface-container"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[13px]">{s.label}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold">
                        <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                        {s.badge}
                      </span>
                    </div>
                    <span className="text-[11px] opacity-85 mt-1.5 block">{s.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Save Button */}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={updateMutation.isPending || !operationalStatus}
                className="flex items-center gap-2 rounded-md bg-primary px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-hover transition-colors disabled:opacity-50"
              >
                {updateMutation.isPending ? "Updating..." : "Save Intake Status"}
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}

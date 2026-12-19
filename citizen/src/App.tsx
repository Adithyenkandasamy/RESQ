import React, { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface Coordinates {
  latitude: number;
  longitude: number;
  accuracy: number;
}

const EMERGENCY_TYPES = [
  { id: "CARDIAC", label: "Cardiac / Breathing", urgency: "CRITICAL" },
  { id: "ACCIDENT", label: "Road Accident", urgency: "CRITICAL" },
  { id: "BLEEDING", label: "Severe Bleeding", urgency: "CRITICAL" },
  { id: "STROKE", label: "Stroke Symptoms", urgency: "CRITICAL" },
  { id: "BURN", label: "Burn / Trauma", urgency: "URGENT" },
  { id: "OTHER", label: "Other Medical Help", urgency: "URGENT" },
] as const;

const FIRST_AID_GUIDES = [
  {
    title: "Unresponsive & Not Breathing (CPR)",
    steps: [
      "Check scene safety and call emergency services immediately.",
      "Place the person flat on their back on a firm surface.",
      "Push hard and fast in the center of the chest (100–120/min, ~5 cm deep).",
      "Continue without stopping until help or an AED arrives.",
    ],
  },
  {
    title: "Severe Bleeding",
    steps: [
      "Apply firm, direct pressure with a clean cloth or bandage.",
      "Do not remove soaked cloths — add more layers on top.",
      "If possible, elevate the injured limb above heart level.",
      "Keep the person warm and calm while waiting for paramedics.",
    ],
  },
  {
    title: "Stroke Check (FAST)",
    steps: [
      "Face: Ask them to smile — check if one side droops.",
      "Arms: Ask them to raise both arms — check if one drifts down.",
      "Speech: Listen for slurred or confused speech.",
      "Time: Note the exact time symptoms started and request urgent help.",
    ],
  },
  {
    title: "Burns",
    steps: [
      "Cool the burn under cool (not ice-cold) running water for 20 minutes.",
      "Remove tight jewelry or watches before swelling begins.",
      "Cover loosely with clean cling film or sterile non-stick dressing.",
      "Do not apply butter, toothpaste, oil, or pop blisters.",
    ],
  },
];

const API_BASE = import.meta.env.VITE_API_URL || "";

export default function App() {
  const [selectedType, setSelectedType] = useState<string>("CARDIAC");
  const [callerName, setCallerName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [manualAddress, setManualAddress] = useState("");
  const [coords, setCoords] = useState<Coordinates | null>(null);
  const [locStatus, setLocStatus] = useState<"idle" | "locating" | "ready" | "error">("idle");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "info" | "error"; text: string } | null>(null);
  const [openGuide, setOpenGuide] = useState<number | null>(0);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  const captureLocation = () => {
    if (!navigator.geolocation) {
      setLocStatus("error");
      return;
    }
    setLocStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
        setLocStatus("ready");
      },
      () => {
        setLocStatus("error");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const handleRequestHelp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const payload = {
      incident_type: selectedType,
      caller_name: callerName.trim() || undefined,
      caller_phone: phone.trim() || undefined,
      description: notes.trim() || `Citizen SOS request: ${selectedType}`,
      location_address: manualAddress.trim() || undefined,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
    };

    try {
      const res = await fetch(`${API_BASE}/api/v1/emergencies/public`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setFeedback({
          kind: "success",
          text: "SOS alert submitted to RESQ dispatch. Stay on the line and keep your phone accessible.",
        });
        setNotes("");
      } else if (res.status === 404 || res.status === 401 || res.status === 403 || res.status === 405) {
        setFeedback({
          kind: "info",
          text: "SOS details prepared locally. Call 108 or 112 immediately — the public citizen dispatch endpoint (/api/v1/emergencies/public) is not yet enabled on the backend.",
        });
      } else {
        setFeedback({
          kind: "error",
          text: "Could not reach dispatch right now. Please dial 108 or 112 immediately.",
        });
      }
    } catch {
      setFeedback({
        kind: "info",
        text: "You appear offline or the backend is unreachable. Dial 108 or 112 directly — offline first-aid steps remain available below.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-base font-extrabold text-white shadow-sm">
              R
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                RESQ SOS
              </h1>
              <p className="text-[11px] font-medium text-slate-500">
                Citizen Emergency Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                isOnline
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-amber-50 text-amber-700"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isOnline ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {isOnline ? "Online" : "Offline Mode"}
            </span>
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstall}
                className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Install App
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 py-5 pb-12">
        {/* Direct Emergency Call Strip */}
        <section className="grid grid-cols-3 gap-2.5">
          {[
            { label: "Ambulance", number: "108", color: "bg-red-600 hover:bg-red-700" },
            { label: "National SOS", number: "112", color: "bg-slate-900 hover:bg-slate-800" },
            { label: "Medical Help", number: "102", color: "bg-blue-600 hover:bg-blue-700" },
          ].map((line) => (
            <a
              key={line.number}
              href={`tel:${line.number}`}
              className={`${line.color} flex flex-col items-center justify-center rounded-xl px-3 py-3 text-white shadow-sm transition-colors`}
            >
              <span className="text-lg font-extrabold leading-none">{line.number}</span>
              <span className="mt-1 text-[11px] font-medium text-white/90">{line.label}</span>
            </a>
          ))}
        </section>

        {/* SOS Request Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Request an Ambulance</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Share your emergency type and live location with dispatch.
          </p>

          <form onSubmit={handleRequestHelp} className="mt-4 space-y-4">
            {/* Emergency Type Grid */}
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Emergency Type
              </label>
              <div className="grid grid-cols-2 gap-2">
                {EMERGENCY_TYPES.map((type) => {
                  const active = selectedType === type.id;
                  return (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setSelectedType(type.id)}
                      className={`rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                        active
                          ? "border-red-600 bg-red-50 text-red-700"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {type.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* GPS Location Capture */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-800">GPS Location</p>
                  <p className="text-xs text-slate-500">
                    {locStatus === "ready" && coords
                      ? `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)} (±${coords.accuracy}m)`
                      : locStatus === "locating"
                      ? "Finding your location..."
                      : locStatus === "error"
                      ? "Could not access GPS — enter address below."
                      : "Tap to attach your current coordinates."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={captureLocation}
                  disabled={locStatus === "locating"}
                  className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {locStatus === "ready" ? "Refresh GPS" : "Share GPS"}
                </button>
              </div>

              {coords && (
                <a
                  href={`https://maps.google.com/?q=${coords.latitude},${coords.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-block text-xs font-semibold text-blue-600 hover:underline"
                >
                  Open pinned location in Google Maps →
                </a>
              )}

              <input
                type="text"
                value={manualAddress}
                onChange={(e) => setManualAddress(e.target.value)}
                placeholder="Landmark or street address (optional)"
                className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100"
              />
            </div>

            {/* Caller Details */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={callerName}
                onChange={(e) => setCallerName(e.target.value)}
                placeholder="Your name (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100"
              />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100"
              />
            </div>

            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What happened? Patient conscious / breathing?"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100"
            />

            {feedback && (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                  feedback.kind === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : feedback.kind === "error"
                    ? "border-red-200 bg-red-50 text-red-800"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-red-600 py-3.5 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-red-700 disabled:opacity-60"
            >
              {submitting ? "Sending SOS Alert..." : "SEND EMERGENCY SOS"}
            </button>
          </form>
        </section>

        {/* Offline First-Aid Guide */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Offline First-Aid Guide</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              Cached Offline
            </span>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {FIRST_AID_GUIDES.map((guide, idx) => {
              const isOpen = openGuide === idx;
              return (
                <div key={guide.title} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => setOpenGuide(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between text-left text-sm font-semibold text-slate-800"
                  >
                    <span>{guide.title}</span>
                    <span className="text-slate-400">{isOpen ? "−" : "+"}</span>
                  </button>
                  {isOpen && (
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-600">
                      {guide.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <footer className="text-center text-xs text-slate-400">
          RESQ Emergency Response Coordination System · Stateless Citizen PWA
        </footer>
      </main>
    </div>
  );
}

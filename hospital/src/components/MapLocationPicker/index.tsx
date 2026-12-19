import React, { useState } from "react";

export interface ParsedCoords {
  latitude: number;
  longitude: number;
}

export function parseMapLocation(input: string): ParsedCoords | null {
  const cleaned = input.trim();
  if (!cleaned) return null;

  const patterns = [
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|query)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/,
  ];

  for (const regex of patterns) {
    const match = cleaned.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { latitude: lat, longitude: lng };
      }
    }
  }
  return null;
}

interface MapLocationPickerProps {
  latitude?: number | null;
  longitude?: number | null;
  onSelect: (coords: ParsedCoords) => void;
}

export function MapLocationPicker({
  latitude,
  longitude,
  onSelect,
}: MapLocationPickerProps) {
  const [rawLink, setRawLink] = useState("");
  const [error, setError] = useState<string | null>(null);

  const mapsUrl =
    latitude != null && longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
      : "https://www.google.com/maps";

  const handleApply = () => {
    const parsed = parseMapLocation(rawLink);
    if (!parsed) {
      setError('Paste a valid Google Maps link or "latitude, longitude".');
      return;
    }
    setError(null);
    onSelect(parsed);
    setRawLink("");
  };

  return (
    <div className="rounded-md border border-outline-variant bg-surface p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-navy">
          Pick location via Google Maps
        </span>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-semibold text-primary hover:underline"
        >
          Open Google Maps →
        </a>
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={rawLink}
          onChange={(e) => {
            setRawLink(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Paste Google Maps URL or lat, lng"
          className="h-9 flex-1 rounded-md border border-outline-variant bg-white px-3 text-xs text-navy focus:border-primary focus:outline-none"
        />
        <button
          type="button"
          onClick={handleApply}
          className="h-9 rounded-md bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover"
        >
          Use Pin
        </button>
      </div>
      {error && <p className="text-xs text-[#ba1a1a]">{error}</p>}
    </div>
  );
}

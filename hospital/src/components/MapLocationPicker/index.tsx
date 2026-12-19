import React, { useEffect, useMemo, useRef, useState } from "react";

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
    if (!match) continue;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180) {
      return { latitude, longitude };
    }
  }
  return null;
}

interface MapLocationPickerProps {
  latitude?: number | null;
  longitude?: number | null;
  onSelect: (coords: ParsedCoords) => void;
}

const TILE_SIZE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;
const INITIAL_CENTER = { latitude: 20.5937, longitude: 78.9629 };

function project({ latitude, longitude }: ParsedCoords, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLatitude = Math.max(-85.05112878, Math.min(85.05112878, latitude));
  const sin = Math.sin((safeLatitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

function unproject(x: number, y: number, zoom: number): ParsedCoords {
  const scale = TILE_SIZE * 2 ** zoom;
  const longitude = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const latitude = (180 / Math.PI) * Math.atan(Math.sinh(n));
  return {
    latitude: Math.max(-85.05112878, Math.min(85.05112878, latitude)),
    longitude: Math.max(-180, Math.min(180, longitude)),
  };
}

export function MapLocationPicker({ latitude, longitude, onSelect }: MapLocationPickerProps) {
  const validSelection =
    latitude != null && longitude != null && Number.isFinite(latitude) && Number.isFinite(longitude);
  const initialCenter = validSelection ? { latitude, longitude } : INITIAL_CENTER;
  const [center, setCenter] = useState<ParsedCoords>(initialCenter);
  const [zoom, setZoom] = useState(15);
  const [size, setSize] = useState({ width: 640, height: 320 });
  const [rawLink, setRawLink] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);
  const selected = validSelection ? { latitude, longitude } : null;

  useEffect(() => {
    if (!mapRef.current) return;
    if (typeof ResizeObserver === "undefined") {
      const measure = () => {
        if (!mapRef.current) return;
        const bounds = mapRef.current.getBoundingClientRect();
        setSize({ width: bounds.width, height: bounds.height });
      };
      measure();
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(mapRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (validSelection) setCenter({ latitude, longitude });
  }, [latitude, longitude, validSelection]);

  const tiles = useMemo(() => {
    const centerPixel = project(center, zoom);
    const left = centerPixel.x - size.width / 2;
    const top = centerPixel.y - size.height / 2;
    const firstX = Math.floor(left / TILE_SIZE);
    const lastX = Math.floor((left + size.width) / TILE_SIZE);
    const firstY = Math.floor(top / TILE_SIZE);
    const lastY = Math.floor((top + size.height) / TILE_SIZE);
    const tileCount = 2 ** zoom;
    const result: Array<{ key: string; src: string; x: number; y: number }> = [];

    for (let tileY = firstY; tileY <= lastY; tileY += 1) {
      if (tileY < 0 || tileY >= tileCount) continue;
      for (let tileX = firstX; tileX <= lastX; tileX += 1) {
        const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
        result.push({
          key: `${zoom}/${wrappedX}/${tileY}`,
          src: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${tileY}.png`,
          x: tileX * TILE_SIZE - left,
          y: tileY * TILE_SIZE - top,
        });
      }
    }
    return { result, centerPixel };
  }, [center, size, zoom]);

  const selectedPosition = selected
    ? (() => {
        const selectedPixel = project(selected, zoom);
        const worldWidth = TILE_SIZE * 2 ** zoom;
        let dx = selectedPixel.x - tiles.centerPixel.x;
        if (dx > worldWidth / 2) dx -= worldWidth;
        if (dx < -worldWidth / 2) dx += worldWidth;
        return { x: size.width / 2 + dx, y: size.height / 2 + selectedPixel.y - tiles.centerPixel.y };
      })()
    : null;

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.moved) return;
    const centerPixel = project(center, zoom);
    setCenter(unproject(centerPixel.x - dx, centerPixel.y - dy, zoom));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && mapRef.current) {
      const bounds = mapRef.current.getBoundingClientRect();
      const centerPixel = project(center, zoom);
      const coords = unproject(
        centerPixel.x + event.clientX - bounds.left - size.width / 2,
        centerPixel.y + event.clientY - bounds.top - size.height / 2,
        zoom,
      );
      setCenter(coords);
      setError(null);
      onSelect(coords);
    }
    dragRef.current = null;
  };

  const applyMapLink = () => {
    const coords = parseMapLocation(rawLink);
    if (!coords) {
      setError('Enter a valid Google Maps link or "latitude, longitude".');
      return;
    }
    setError(null);
    setCenter(coords);
    onSelect(coords);
    setRawLink("");
  };

  return (
    <section className="rounded-md border border-outline-variant bg-white p-3 space-y-2" aria-label="Choose hospital location on map">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-semibold text-navy">Choose the hospital location</h3>
          <p className="text-[11px] text-navy-secondary">Click the map to place the pin. Drag to move around and use + / − to zoom.</p>
        </div>
        {validSelection && (
          <span className="text-[11px] font-semibold tabular-nums text-navy">
            {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </span>
        )}
      </div>

      <div
        ref={mapRef}
        className="relative h-72 w-full touch-none select-none overflow-hidden rounded border border-outline-variant bg-[#e7edf0] cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { dragRef.current = null; }}
        role="application"
        aria-label="Map. Click to select a hospital location or drag to pan."
      >
        {tiles.result.map((tile) => (
          <img
            key={tile.key}
            src={tile.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute h-64 w-64 max-w-none"
            style={{ left: tile.x, top: tile.y }}
          />
        ))}
        {selectedPosition && selectedPosition.x >= 0 && selectedPosition.x <= size.width && selectedPosition.y >= 0 && selectedPosition.y <= size.height && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full"
            style={{ left: selectedPosition.x, top: selectedPosition.y }}
            aria-label="Selected hospital location"
          >
            <div className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#ba1a1a] text-white shadow-lg">
              <span className="h-2.5 w-2.5 rounded-full bg-white" />
              <span className="absolute -bottom-1 h-2 w-2 rotate-45 bg-[#ba1a1a]" />
            </div>
          </div>
        )}
        <div className="absolute right-2 top-2 z-20 flex flex-col overflow-hidden rounded border border-outline-variant bg-white shadow-sm">
          <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value + 1))} className="h-9 w-9 text-lg font-semibold text-navy hover:bg-surface" aria-label="Zoom in">+</button>
          <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value - 1))} className="h-9 w-9 border-t border-outline-variant text-lg font-semibold text-navy hover:bg-surface" aria-label="Zoom out">−</button>
        </div>
        <span className="absolute bottom-1 left-1 z-20 rounded bg-white/90 px-1.5 py-0.5 text-[10px] text-navy-secondary">
          © OpenStreetMap contributors
        </span>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={rawLink}
          onChange={(event) => { setRawLink(event.target.value); if (error) setError(null); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyMapLink(); } }}
          placeholder="Or paste a map link / latitude, longitude"
          aria-label="Map link or coordinates"
          className="h-9 min-w-0 flex-1 rounded-md border border-outline-variant bg-white px-3 text-xs text-navy focus:border-primary focus:outline-none"
        />
        <button type="button" onClick={applyMapLink} className="h-9 rounded-md bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-hover">
          Use coordinates
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-[#ba1a1a]">{error}</p>}
    </section>
  );
}

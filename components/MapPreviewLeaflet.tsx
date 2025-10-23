"use client";

import { useEffect, useRef, useState } from "react";
import L, { Map as LeafletMap, Marker as LeafletMarker } from "leaflet";
import "leaflet/dist/leaflet.css";

// 👇👇 FIX: import marker images and wire them to Leaflet's default icon
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: (markerIcon2x as any).src ?? markerIcon2x,
  iconUrl: (markerIcon as any).src ?? markerIcon,
  shadowUrl: (markerShadow as any).src ?? markerShadow,
});

type Props = { address?: string; className?: string };

export default function MapPreviewLeaflet({ address, className }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);

  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");

  // debounce
  const [debounced, setDebounced] = useState(address?.trim() ?? "");
  useEffect(() => {
    const id = setTimeout(() => setDebounced(address?.trim() ?? ""), 400);
    return () => clearTimeout(id);
  }, [address]);

  // init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([39.8283, -98.5795], 4); // US center
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);
    mapRef.current = map;
  }, []);

  // geocode via Photon
  useEffect(() => {
    if (!mapRef.current) return;

    const go = async () => {
      const q = debounced;
      if (!q || q.length < 5) {
        setStatus("idle");
        if (markerRef.current) {
          markerRef.current.remove();
          markerRef.current = null;
        }
        mapRef.current!.setView([39.8283, -98.5795], 4);
        return;
      }

      setStatus("loading");
      try {
        const r = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`
        );
        const json = await r.json();
        const f = json?.features?.[0];
        const coords = f?.geometry?.coordinates;
        if (!coords) throw new Error("no result");
        const [lng, lat] = coords as [number, number];

        const map = mapRef.current!;
        if (!markerRef.current) {
          markerRef.current = L.marker([lat, lng], { title: "Selected address" }).addTo(map);
        } else {
          markerRef.current.setLatLng([lat, lng]);
        }
        map.flyTo([lat, lng], 14);
        setStatus("ok");
      } catch {
        setStatus("error");
        if (markerRef.current) {
          markerRef.current.remove();
          markerRef.current = null;
        }
      }
    };

    go();
  }, [debounced]);

  useEffect(() => {
    return () => {
      if (markerRef.current) markerRef.current.remove();
      if (mapRef.current) mapRef.current.remove();
      markerRef.current = null;
      mapRef.current = null;
    };
  }, []);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className={`w-full rounded-xl border overflow-hidden ${className ?? "h-64"}`}
      />
      <p className="text-xs text-muted-foreground">
        {status === "idle" && "Enter a full address to preview on the map."}
        {status === "loading" && "Locating…"}
        {status === "ok" && "Preview only. Pin may not reflect exact parcel boundaries."}
        {status === "error" && "Couldn’t locate that address. You can still proceed with a manual value."}
      </p>
    </div>
  );
}

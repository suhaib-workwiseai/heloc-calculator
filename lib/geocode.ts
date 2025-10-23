// lib/geocode.ts
export type GeocodeResult = {
    lat: number;
    lng: number;
    name?: string;
  };
  
  /**
   * Geocode with Photon (free; OpenStreetMap-based)
   * API: https://photon.komoot.io/
   */
  export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
    const q = address.trim();
    if (!q) return null;
  
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
  
    const json = await res.json();
    const feat = json?.features?.[0];
    const coords = feat?.geometry?.coordinates;
    if (!coords || coords.length < 2) return null;
  
    const [lng, lat] = coords;
    const label =
      feat?.properties?.name ||
      feat?.properties?.street ||
      feat?.properties?.city ||
      feat?.properties?.county;
    return { lat, lng, name: label };
  }
  
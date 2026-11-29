export type LatLon = { lat: number; lon: number };

const GRID_RE = /^[A-R]{2}\d{2}([A-X]{2}(\d{2})?)?$/;

export function gridToLatLon(grid: string): LatLon | null {
  const g = grid.toUpperCase().trim();
  if (!GRID_RE.test(g)) return null;

  let lon = (g.charCodeAt(0) - 65) * 20 - 180;
  let lat = (g.charCodeAt(1) - 65) * 10 - 90;
  lon += Number(g[2]) * 2;
  lat += Number(g[3]);
  let lonSize = 2;
  let latSize = 1;

  if (g.length >= 6) {
    lon += (g.charCodeAt(4) - 65) * (2 / 24);
    lat += (g.charCodeAt(5) - 65) * (1 / 24);
    lonSize = 2 / 24;
    latSize = 1 / 24;
  }
  if (g.length >= 8) {
    lon += Number(g[6]) * (2 / 240);
    lat += Number(g[7]) * (1 / 240);
    lonSize = 2 / 240;
    latSize = 1 / 240;
  }

  return { lat: lat + latSize / 2, lon: lon + lonSize / 2 };
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDeg(a: LatLon, b: LatLon): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLon = toRad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

export function formatBearing(deg: number): string {
  const rounded = ((Math.round(deg) % 360) + 360) % 360;
  return `${String(rounded).padStart(3, "0")}°`;
}

export function formatDistance(km: number): string {
  const miles = km * 0.621371;
  return `${Math.round(miles).toLocaleString()} mi · ${Math.round(km).toLocaleString()} km`;
}

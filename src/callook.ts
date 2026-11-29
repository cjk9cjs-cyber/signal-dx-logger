import type { FccHit } from "./types.ts";

type CallookResponse = {
  status?: string;
  name?: string;
  address?: { line2?: string; state?: string };
  location?: { gridsquare?: string };
};

function cityAndState(line2: string, explicit?: string): { city: string; state: string } {
  const match = line2.match(/^([^,]+),\s*([A-Za-z]{2})\b/);
  return {
    city: (match?.[1] ?? line2.split(",")[0] ?? "").trim(),
    state: (explicit || match?.[2] || "").trim().toUpperCase(),
  };
}

export async function lookupFcc(call: string, signal: AbortSignal): Promise<FccHit | null> {
  try {
    const response = await fetch(`https://callook.info/${encodeURIComponent(call)}/json`, { signal });
    if (!response.ok) return null;
    const data = (await response.json()) as CallookResponse;
    if (data.status !== "VALID") return null;
    const place = cityAndState(data.address?.line2 ?? "", data.address?.state);
    return {
      name: data.name?.trim() ?? "",
      qth: place.city,
      state: place.state,
      grid: data.location?.gridsquare?.trim().toUpperCase() ?? "",
    };
  } catch {
    return null;
  }
}

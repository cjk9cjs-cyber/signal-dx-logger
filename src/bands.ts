export const BANDS = [
  "160m",
  "80m",
  "60m",
  "40m",
  "30m",
  "20m",
  "17m",
  "15m",
  "12m",
  "10m",
  "6m",
  "2m",
  "1.25m",
  "70cm",
  "33cm",
  "23cm",
] as const;

export const AWARD_BANDS = ["160m", "80m", "40m", "30m", "20m", "17m", "15m", "12m", "10m", "6m"] as const;

export const MODES = [
  "SSB",
  "CW",
  "FT8",
  "FT4",
  "RTTY",
  "PSK31",
  "FM",
  "AM",
  "JS8",
  "SSTV",
  "OLIVIA",
  "VARA",
  "DMR",
  "DIGU",
  "PKT",
] as const;

const PHONE = new Set(["SSB", "AM", "FM", "SSTV", "DMR"]);

const SSB_FREQ: Record<string, string> = {
  "160m": "1.900",
  "80m": "3.750",
  "60m": "5.357",
  "40m": "7.150",
  "30m": "10.136",
  "20m": "14.200",
  "17m": "18.100",
  "15m": "21.300",
  "12m": "24.930",
  "10m": "28.400",
  "6m": "50.125",
  "2m": "146.520",
  "1.25m": "223.500",
  "70cm": "432.100",
  "33cm": "927.500",
  "23cm": "1296.100",
};

const CW_FREQ: Record<string, string> = {
  "160m": "1.830",
  "80m": "3.550",
  "40m": "7.030",
  "30m": "10.110",
  "20m": "14.030",
  "17m": "18.070",
  "15m": "21.030",
  "12m": "24.900",
  "10m": "28.030",
  "6m": "50.090",
  "2m": "144.100",
};

const FT8_FREQ: Record<string, string> = {
  "160m": "1.840",
  "80m": "3.573",
  "40m": "7.074",
  "30m": "10.136",
  "20m": "14.074",
  "17m": "18.100",
  "15m": "21.074",
  "12m": "24.915",
  "10m": "28.074",
  "6m": "50.313",
  "2m": "144.174",
};

const BAND_EDGES: [number, number, string][] = [
  [1.8, 2.0, "160m"],
  [3.5, 4.0, "80m"],
  [5.0, 5.5, "60m"],
  [7.0, 7.3, "40m"],
  [10.1, 10.15, "30m"],
  [14.0, 14.35, "20m"],
  [18.068, 18.168, "17m"],
  [21.0, 21.45, "15m"],
  [24.89, 24.99, "12m"],
  [28.0, 29.7, "10m"],
  [50, 54, "6m"],
  [144, 148, "2m"],
  [219, 225, "1.25m"],
  [420, 450, "70cm"],
  [902, 928, "33cm"],
  [1240, 1300, "23cm"],
];

export function rstFor(mode: string): string {
  return PHONE.has(mode) ? "59" : "599";
}

export function suggestFreq(band: string, mode: string): string {
  if (mode === "FT8" || mode === "FT4" || mode === "JS8") return FT8_FREQ[band] ?? SSB_FREQ[band] ?? "";
  if (mode === "CW") return CW_FREQ[band] ?? SSB_FREQ[band] ?? "";
  return SSB_FREQ[band] ?? "";
}

const STOCK_FREQS = new Set<string>();
for (const band of BANDS) {
  STOCK_FREQS.add(suggestFreq(band, "SSB"));
  STOCK_FREQS.add(suggestFreq(band, "CW"));
  STOCK_FREQS.add(suggestFreq(band, "FT8"));
}

export function isStockFreq(freq: string): boolean {
  return STOCK_FREQS.has(freq.trim());
}

export function parseFreqMhz(input: string): number | null {
  const raw = input.trim();
  if (!raw) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n >= 1800 ? n / 1000 : n;
}

export function bandForFreq(mhz: number): string | null {
  for (const [low, high, band] of BAND_EDGES) {
    if (mhz >= low && mhz <= high) return band;
  }
  return null;
}

export function utcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function utcTime(d: Date): string {
  return d.toISOString().slice(11, 16);
}

export function normalizeTime(value: string): string {
  const trimmed = value.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 4 || digits.length === 6) return `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
  return trimmed;
}

export function normalizeDate(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 8) return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
  return trimmed;
}

export function toAdifBand(band: string): string {
  return band.toUpperCase();
}

export function fromAdifBand(band: string): string {
  const value = band.trim().toUpperCase();
  if (!value) return "";
  if (value.endsWith("CM")) return `${value.slice(0, -2).toLowerCase()}cm`;
  if (value.endsWith("M")) return `${value.slice(0, -1).toLowerCase()}m`;
  return band.trim();
}

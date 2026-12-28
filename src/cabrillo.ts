import type { CabrilloSettings, Qso } from "./types.ts";

export const CABRILLO_VERSION = "3.0";

export const CABRILLO_CONTESTS = [
  "ARRL-10",
  "ARRL-160",
  "ARRL-DIGI",
  "ARRL-DX-CW",
  "ARRL-DX-SSB",
  "ARRL-SS-CW",
  "ARRL-SS-SSB",
  "CQ-160-CW",
  "CQ-160-SSB",
  "CQ-WPX-CW",
  "CQ-WPX-RTTY",
  "CQ-WPX-SSB",
  "CQ-WW-CW",
  "CQ-WW-RTTY",
  "CQ-WW-SSB",
  "IARU-HF",
  "NAQP-CW",
  "NAQP-RTTY",
  "NAQP-SSB",
  "WW-DIGI",
] as const;

export const CATEGORY_OPERATORS = ["SINGLE-OP", "MULTI-OP", "CHECKLOG"] as const;
export const CATEGORY_BANDS = ["ALL", "160M", "80M", "40M", "20M", "15M", "10M", "6M", "2M", "222", "432"] as const;
export const CATEGORY_MODES = ["MIXED", "CW", "SSB", "DIGI", "RTTY", "FM"] as const;
export const CATEGORY_POWERS = ["HIGH", "LOW", "QRP"] as const;
export const CATEGORY_ASSISTED = ["NON-ASSISTED", "ASSISTED"] as const;
export const CATEGORY_STATIONS = ["FIXED", "MOBILE", "PORTABLE", "ROVER", "EXPEDITION", "HQ"] as const;
export const RECEIVED_FROM = ["exchange", "grid", "state", "cq", "name"] as const;

export type ReceivedFrom = (typeof RECEIVED_FROM)[number];

export const DEFAULT_CABRILLO: CabrilloSettings = {
  contest: "",
  email: "",
  location: "",
  club: "",
  operators: "",
  categoryOperator: "SINGLE-OP",
  categoryBand: "ALL",
  categoryMode: "MIXED",
  categoryPower: "LOW",
  categoryAssisted: "NON-ASSISTED",
  categoryStation: "FIXED",
  sentExchange: "",
  receivedFrom: "exchange",
  soapbox: "",
  dates: "all",
  startDate: "",
  endDate: "",
};

export type CabrilloStation = {
  callsign: string;
  name: string;
  grid: string;
};

const HF_KHZ: Record<string, number> = {
  "160m": 1800,
  "80m": 3500,
  "60m": 5357,
  "40m": 7000,
  "30m": 10100,
  "20m": 14000,
  "17m": 18068,
  "15m": 21000,
  "12m": 24890,
  "10m": 28000,
};

const VHF_TOKEN: Record<string, string> = {
  "6m": "50",
  "4m": "70",
  "2m": "144",
  "1.25m": "222",
  "70cm": "432",
  "33cm": "902",
  "23cm": "1.2G",
  "13cm": "2.3G",
  "9cm": "3.4G",
  "6cm": "5.7G",
  "3cm": "10G",
};

function oneOf(value: string, allowed: readonly string[], fallback: string): string {
  const text = value.trim().toUpperCase();
  return allowed.includes(text) ? text : fallback;
}

export function contestName(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
}

function clean(value: string): string {
  return value.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
}

function callOf(value: string): string {
  return clean(value).toUpperCase().replace(/[^A-Z0-9/]/g, "").slice(0, 13);
}

function exchangeOf(value: string): string {
  return clean(value).toUpperCase();
}

function cabrilloMode(mode: string): "CW" | "PH" | "FM" | "RY" | "DG" {
  const text = mode.trim().toUpperCase();
  if (text === "CW") return "CW";
  if (text === "FM") return "FM";
  if (text === "RTTY" || text === "RY" || text === "BAUDOT") return "RY";
  if (text === "SSB" || text === "USB" || text === "LSB" || text === "AM" || text === "PH" || text === "PHONE") return "PH";
  return "DG";
}

function reportOf(value: string, mode: "CW" | "PH" | "FM" | "RY" | "DG"): string {
  const text = clean(value).toUpperCase().replace(/ /g, "");
  if (text) return text.slice(0, 6);
  return mode === "PH" || mode === "FM" ? "59" : "599";
}

export function cabrilloFrequency(qso: Pick<Qso, "freq" | "band">): string {
  const band = qso.band.trim().toLowerCase();
  if (qso.freq !== null && qso.freq > 0 && qso.freq < 30) return Number((qso.freq * 1000).toFixed(0)).toString();
  if (HF_KHZ[band]) return String(HF_KHZ[band]);
  if (VHF_TOKEN[band]) return VHF_TOKEN[band];
  if (qso.freq !== null && qso.freq >= 30) return String(Math.round(qso.freq));
  return "14000";
}

function dayOf(value: string): string {
  const digits = value.replaceAll("-", "");
  if (!/^\d{8}$/.test(digits)) return "";
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
}

function utcStamp(qso: Pick<Qso, "date" | "timeOn">): { date: string; time: string; sort: string } | null {
  const digits = qso.date.replaceAll("-", "");
  if (!/^\d{8}$/.test(digits)) return null;
  const clock = qso.timeOn.replaceAll(":", "");
  if (!/^\d{4,6}$/.test(clock)) return null;
  const date = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  const time = clock.slice(0, 4);
  return { date, time, sort: `${digits}${time}` };
}

function receivedExchange(qso: Qso, from: string): string {
  if (from === "grid") return qso.grid;
  if (from === "state") return qso.state;
  if (from === "cq") return qso.cqZone ? String(qso.cqZone) : "";
  if (from === "name") return qso.name;
  return qso.exchRcvd || qso.grid || qso.state || (qso.cqZone ? String(qso.cqZone) : "");
}

function tagLines(name: string, value: string, max = 75): string[] {
  const text = clean(value);
  if (!text) return [];
  const prefix = `${name}: `;
  const room = Math.max(8, max - prefix.length);
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const piece = word.slice(0, room);
    if (!line) line = piece;
    else if (line.length + 1 + piece.length <= room) line = `${line} ${piece}`;
    else {
      lines.push(`${prefix}${line}`);
      line = piece;
    }
  }
  if (line) lines.push(`${prefix}${line}`);
  return lines;
}

function emailOf(value: string): string {
  const text = clean(value);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text : "";
}

export function exportCabrillo(qsos: Qso[], header: CabrilloSettings, station: CabrilloStation): string {
  const contest = contestName(header.contest);
  const call = callOf(station.callsign);
  const from = oneOf(header.receivedFrom, RECEIVED_FROM, "exchange");
  const sentFallback = exchangeOf(header.sentExchange || station.grid);
  const lines = [
    `START-OF-LOG: ${CABRILLO_VERSION}`,
    `CREATED-BY: Signal DX Logbook 1.2.10`,
    contest ? `CONTEST: ${contest}` : "",
    call ? `CALLSIGN: ${call}` : "",
    `CATEGORY-OPERATOR: ${oneOf(header.categoryOperator, CATEGORY_OPERATORS, "SINGLE-OP")}`,
    `CATEGORY-BAND: ${oneOf(header.categoryBand, CATEGORY_BANDS, "ALL")}`,
    `CATEGORY-MODE: ${oneOf(header.categoryMode, CATEGORY_MODES, "MIXED")}`,
    `CATEGORY-POWER: ${oneOf(header.categoryPower, CATEGORY_POWERS, "LOW")}`,
    `CATEGORY-ASSISTED: ${oneOf(header.categoryAssisted, CATEGORY_ASSISTED, "NON-ASSISTED")}`,
    `CATEGORY-STATION: ${oneOf(header.categoryStation, CATEGORY_STATIONS, "FIXED")}`,
    `CERTIFICATE: YES`,
    ...tagLines("NAME", station.name),
    emailOf(header.email) ? `EMAIL: ${emailOf(header.email)}` : "",
    station.grid.trim() ? `GRID-LOCATOR: ${callOf(station.grid).slice(0, 8)}` : "",
    ...tagLines("LOCATION", header.location),
    ...tagLines("CLUB", header.club),
    ...tagLines("OPERATORS", header.operators || call),
    ...tagLines("SOAPBOX", header.soapbox),
  ].filter(Boolean);

  const ranged = header.dates === "range";
  const start = ranged ? dayOf(header.startDate) : "";
  const end = ranged ? dayOf(header.endDate) : "";
  const contacts = qsos
    .filter((qso) => {
      const day = dayOf(qso.date);
      if (!day) return false;
      if (start && day < start) return false;
      if (end && day > end) return false;
      return true;
    })
    .map((qso) => ({ qso, stamp: utcStamp(qso) }))
    .filter((item): item is { qso: Qso; stamp: { date: string; time: string; sort: string } } => item.stamp !== null && Boolean(callOf(item.qso.call)))
    .sort((a, b) => a.stamp.sort.localeCompare(b.stamp.sort) || a.qso.call.localeCompare(b.qso.call));

  for (const { qso, stamp } of contacts) {
    const mode = cabrilloMode(qso.mode);
    const sent = exchangeOf(qso.exchSent || sentFallback) || "-";
    const rcvd = exchangeOf(receivedExchange(qso, from)) || "-";
    lines.push(
      [
        "QSO:",
        cabrilloFrequency(qso),
        mode,
        stamp.date,
        stamp.time,
        call || "UNKNOWN",
        reportOf(qso.rstSent, mode),
        sent,
        callOf(qso.call),
        reportOf(qso.rstRcvd, mode),
        rcvd,
        "0",
      ].join(" "),
    );
  }

  lines.push("END-OF-LOG:");
  return `${lines.join("\r\n")}\r\n`;
}

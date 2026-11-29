import type { Qso } from "../types.ts";

const PHONE = new Set(["SSB", "USB", "LSB", "AM", "FM", "PHONE", "DIGITALVOICE", "DV"]);
const CW = new Set(["CW", "CW-R"]);
const DATA = new Set([
  "FT8",
  "FT4",
  "DATA",
  "RTTY",
  "PSK",
  "PSK31",
  "PSK63",
  "JT65",
  "JT9",
  "MFSK",
  "OLIVIA",
  "CONTESTI",
  "DOMINO",
  "THOR",
  "DIGITAL",
]);

function modeGroup(mode: string): string {
  const value = mode.trim().toUpperCase();
  if (PHONE.has(value)) return "PHONE";
  if (CW.has(value)) return "CW";
  if (DATA.has(value)) return "DATA";
  return value;
}

export function modesCompatible(left: string, right: string): boolean {
  const a = left.trim().toUpperCase();
  const b = right.trim().toUpperCase();
  if (!a || !b) return false;
  return a === b || modeGroup(a) === modeGroup(b);
}

function bandKey(band: string): string {
  return band.trim().toUpperCase().replace(/\s+/g, "");
}

function minutesOf(time: string): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function findQsoMatch(local: Qso[], remote: Qso, used: Set<string>): Qso | null {
  const call = remote.call.trim().toUpperCase();
  const band = bandKey(remote.band);
  const remoteMin = minutesOf(remote.timeOn);
  if (!call || !remote.date || !band || remoteMin === null) return null;
  const candidates: { qso: Qso; gap: number; mode: boolean }[] = [];
  for (const qso of local) {
    if (used.has(qso.id)) continue;
    if (qso.call.trim().toUpperCase() !== call || qso.date !== remote.date || bandKey(qso.band) !== band) continue;
    const minutes = minutesOf(qso.timeOn);
    if (minutes === null) continue;
    const gap = Math.abs(minutes - remoteMin);
    if (gap > 30) continue;
    candidates.push({ qso, gap, mode: modesCompatible(qso.mode, remote.mode) });
  }
  if (candidates.length === 0) return null;
  const compatible = candidates.filter((item) => item.mode);
  const pool = compatible.length > 0 ? compatible : candidates;
  pool.sort((a, b) => a.gap - b.gap);
  return pool[0].qso;
}

function fillBlanks(qso: Qso, remote: Qso): Qso {
  const next = { ...qso };
  if (!next.grid && remote.grid) next.grid = remote.grid;
  if (!next.state && remote.state) next.state = remote.state;
  if (next.dxcc === null && remote.dxcc !== null) {
    next.dxcc = remote.dxcc;
    if (!next.country) next.country = remote.country;
    if (!next.continent) next.continent = remote.continent;
  }
  return next;
}

function signature(qso: Qso): string {
  return [qso.lotwSent, qso.lotwRcvd, qso.eqslSent, qso.eqslRcvd, qso.grid, qso.state, qso.dxcc ?? "", qso.country].join("|");
}

function applyRemote(local: Qso[], remote: Qso[], update: (qso: Qso, record: Qso) => Qso): { changed: Qso[]; matched: number } {
  const used = new Set<string>();
  const changed: Qso[] = [];
  for (const record of remote) {
    const hit = findQsoMatch(local, record, used);
    if (!hit) continue;
    used.add(hit.id);
    const next = update(hit, record);
    if (signature(hit) !== signature(next)) changed.push(next);
  }
  return { changed, matched: used.size };
}

export function applyLotwConfirmations(local: Qso[], remote: Qso[]): { changed: Qso[]; matched: number } {
  return applyRemote(local, remote, (qso, record) => {
    const next = fillBlanks(qso, record);
    next.lotwRcvd = "Y";
    next.lotwSent = "Y";
    next.updatedAt = Date.now();
    return next;
  });
}

export function applyLotwUploads(local: Qso[], remote: Qso[]): { changed: Qso[]; matched: number } {
  return applyRemote(local, remote, (qso, record) => {
    const next = fillBlanks(qso, record);
    next.lotwSent = "Y";
    next.updatedAt = Date.now();
    return next;
  });
}

export function applyEqslInbox(local: Qso[], remote: Qso[]): { changed: Qso[]; matched: number } {
  return applyRemote(local, remote, (qso, record) => {
    const next = fillBlanks(qso, record);
    next.eqslRcvd = "Y";
    next.updatedAt = Date.now();
    return next;
  });
}

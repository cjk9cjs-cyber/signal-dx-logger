import { dupeKey, parseAdif } from "./adif.ts";
import { bandForFreq } from "./bands.ts";
import { lookupCall } from "./dxcc.ts";
import type { QslFlag, Qso, Settings } from "./types.ts";

export type RemoteQso = {
  call: string;
  grid: string;
  freqHz: number;
  mode: string;
  rstSent: string;
  rstRcvd: string;
  txPower: string;
  comment: string;
  name: string;
  date: string;
  timeOn: string;
  timeOff: string;
  operator: string;
  myCall: string;
  myGrid: string;
  band: string;
  myRig: string;
  antenna: string;
};

function blankQso(partial: Omit<Qso, "qslSent" | "qslRcvd" | "lotwSent" | "lotwRcvd" | "eqslSent" | "eqslRcvd" | "clublogSent" | "qslshackSent" | "qrzSent">): Qso {
  const none: QslFlag = "N";
  return {
    ...partial,
    qslSent: none,
    qslRcvd: none,
    lotwSent: none,
    lotwRcvd: none,
    eqslSent: none,
    eqslRcvd: none,
    clublogSent: none,
    qslshackSent: none,
    qrzSent: none,
  };
}

function kept(existing: QslFlag, incoming: QslFlag): QslFlag {
  return existing === "Y" || incoming === "Y" ? "Y" : "N";
}

function keepFilled(saved: Qso, existing: Qso): void {
  const text = (value: string | null | undefined) => (value ?? "").trim();
  const fields = ["name", "qth", "state", "grid", "country", "continent", "iota", "comment", "txPower", "myRig", "antenna", "operator", "myGrid", "rstSent", "rstRcvd", "exchSent", "exchRcvd", "band", "mode", "timeOff"] as const;
  for (const field of fields) {
    if (!text(saved[field]) && text(existing[field])) saved[field] = existing[field];
  }
  if (saved.freq == null && existing.freq != null) saved.freq = existing.freq;
  if (saved.dxcc == null && existing.dxcc != null) saved.dxcc = existing.dxcc;
  if (saved.cqZone == null && existing.cqZone != null) saved.cqZone = existing.cqZone;
  if (saved.ituZone == null && existing.ituZone != null) saved.ituZone = existing.ituZone;
}

export function qsoFromRemote(remote: RemoteQso, settings: Settings, now = Date.now()): Qso | null {
  const call = remote.call.trim().toUpperCase();
  if (!call || !/^\d{4}-\d{2}-\d{2}$/.test(remote.date) || !/^\d{2}:\d{2}$/.test(remote.timeOn)) return null;
  const mhz = remote.freqHz > 0 ? remote.freqHz / 1_000_000 : null;
  const hit = lookupCall(call);
  return blankQso({
    id: crypto.randomUUID(),
    call,
    date: remote.date,
    timeOn: remote.timeOn,
    timeOff: /^\d{2}:\d{2}$/.test(remote.timeOff) ? remote.timeOff : remote.timeOn,
    band: (remote.band ?? "").trim() || (mhz === null ? "" : bandForFreq(mhz) ?? ""),
    freq: mhz,
    mode: remote.mode.trim().toUpperCase(),
    rstSent: remote.rstSent.trim(),
    rstRcvd: remote.rstRcvd.trim(),
    exchSent: "",
    exchRcvd: "",
    name: remote.name.trim(),
    qth: "",
    grid: remote.grid.trim().toUpperCase(),
    state: "",
    country: hit?.name ?? "",
    dxcc: hit?.id ?? null,
    continent: hit?.continent ?? "",
    cqZone: hit?.cq ?? null,
    ituZone: hit?.itu ?? null,
    comment: remote.comment.trim(),
    txPower: (remote.txPower ?? "").trim() || settings.txPower,
    myRig: (remote.myRig ?? "").trim() || settings.myRig,
    antenna: (remote.antenna ?? "").trim() || settings.myAntenna,
    iota: "",
    operator: (remote.operator || remote.myCall || settings.myCall).trim().toUpperCase(),
    myGrid: (remote.myGrid || settings.myGrid).trim().toUpperCase(),
    createdAt: now,
    updatedAt: now,
  });
}

export function qsosFromAdif(adif: string, settings: Settings): Qso[] {
  return parseAdif(adif).map((qso) => ({
    ...qso,
    txPower: qso.txPower || settings.txPower,
    myRig: qso.myRig || settings.myRig,
    antenna: qso.antenna || settings.myAntenna,
    operator: qso.operator || settings.myCall,
    myGrid: qso.myGrid || settings.myGrid,
  }));
}

export function placeRemoteQso(current: Qso[], incoming: Qso, replace: boolean): { qsos: Qso[]; saved: Qso | null; added: boolean } {
  const existing = current.find((qso) => dupeKey(qso) === dupeKey(incoming));
  if (existing && !replace) return { qsos: current, saved: null, added: false };
  if (!existing) return { qsos: [...current, incoming], saved: incoming, added: true };
  const saved: Qso = {
    ...incoming,
    id: existing.id,
    createdAt: existing.createdAt,
    qslSent: kept(existing.qslSent, incoming.qslSent),
    qslRcvd: kept(existing.qslRcvd, incoming.qslRcvd),
    lotwSent: kept(existing.lotwSent, incoming.lotwSent),
    lotwRcvd: kept(existing.lotwRcvd, incoming.lotwRcvd),
    eqslSent: kept(existing.eqslSent, incoming.eqslSent),
    eqslRcvd: kept(existing.eqslRcvd, incoming.eqslRcvd),
    clublogSent: kept(existing.clublogSent, incoming.clublogSent),
    qslshackSent: kept(existing.qslshackSent, incoming.qslshackSent),
    qrzSent: kept(existing.qrzSent, incoming.qrzSent),
  };
  keepFilled(saved, existing);
  return { qsos: current.map((qso) => (qso.id === existing.id ? saved : qso)), saved, added: false };
}

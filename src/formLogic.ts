import { bandForFreq, isStockFreq, parseFreqMhz, rstFor, suggestFreq, utcDate, utcTime } from "./bands.ts";
import { entityByName, lookupCall } from "./dxcc.ts";
import { normalizeState } from "./places.ts";
import type { QrzRecord } from "./qrzFill.ts";
import type { FccHit, FormState, Qso, Settings } from "./types.ts";

const AUTO_FIELDS = [
  ["name", "autoName"],
  ["qth", "autoQth"],
  ["grid", "autoGrid"],
  ["state", "autoState"],
] as const;

export function emptyForm(settings: Settings, now = new Date()): FormState {
  return {
    call: "",
    date: utcDate(now),
    timeOn: utcTime(now),
    timeOff: "",
    dateLive: true,
    timeLive: true,
    band: "20m",
    freq: "14.200",
    mode: "SSB",
    rstSent: "59",
    rstRcvd: "59",
    exchSent: "",
    exchRcvd: "",
    name: "",
    qth: "",
    grid: "",
    state: "",
    country: "",
    dxcc: null,
    continent: "",
    cqZone: null,
    ituZone: null,
    comment: "",
    qslSent: false,
    qslRcvd: false,
    lotwSent: false,
    lotwRcvd: false,
    eqslSent: false,
    eqslRcvd: false,
    txPower: settings.txPower,
    myRig: settings.myRig,
    antenna: settings.myAntenna,
    iota: "",
    operator: settings.myCall,
    myGrid: settings.myGrid,
    countryTouched: false,
    stateTouched: false,
    autoName: "",
    autoQth: "",
    autoGrid: "",
    autoState: "",
    autoIota: "",
  };
}

function applyEntity(next: FormState, call: string): void {
  const hit = lookupCall(call);
  next.dxcc = hit?.id ?? null;
  next.country = hit?.name ?? "";
  next.continent = hit?.continent ?? "";
  next.cqZone = hit?.cq ?? null;
  next.ituZone = hit?.itu ?? null;
}

function applyAutoState(next: FormState): void {
  if (next.stateTouched) return;
  if (next.dxcc === 6) next.state = "AK";
  else if (next.dxcc === 110) next.state = "HI";
  else if (next.state === "AK" || next.state === "HI") next.state = "";
}

export function reduceForm(prev: FormState, patch: Partial<FormState>): FormState {
  const next: FormState = { ...prev, ...patch };

  if (patch.mode && patch.mode !== prev.mode) {
    if (prev.rstSent === rstFor(prev.mode)) next.rstSent = rstFor(patch.mode);
    if (prev.rstRcvd === rstFor(prev.mode)) next.rstRcvd = rstFor(patch.mode);
  }

  if (patch.freq !== undefined && patch.band === undefined) {
    const mhz = parseFreqMhz(patch.freq);
    const band = mhz === null ? null : bandForFreq(mhz);
    if (band) next.band = band;
  }

  if (
    ((patch.band && patch.band !== prev.band) || (patch.mode && patch.mode !== prev.mode)) &&
    patch.freq === undefined
  ) {
    if (!prev.freq || isStockFreq(prev.freq)) next.freq = suggestFreq(next.band, next.mode);
  }

  if (patch.call !== undefined && patch.call.toUpperCase() !== prev.call) {
    next.call = patch.call.toUpperCase();
    for (const [field, auto] of AUTO_FIELDS) {
      if (next[field] === prev[auto]) next[field] = "";
      next[auto] = "";
    }
    if (!prev.countryTouched) applyEntity(next, next.call);
    applyAutoState(next);
    if (next.iota === prev.autoIota) next.iota = "";
    next.autoIota = "";
  }

  if (patch.country !== undefined && patch.call === undefined) {
    next.countryTouched = true;
    const entity = entityByName(patch.country);
    if (entity) {
      next.dxcc = entity.id;
      next.continent = entity.continent;
      next.cqZone = entity.cq;
      next.ituZone = entity.itu;
      next.country = entity.name;
    } else {
      next.dxcc = null;
    }
  }

  if (patch.state !== undefined && patch.call === undefined) {
    next.stateTouched = true;
    next.state = normalizeState(patch.state);
  }

  return next;
}

export function applyFcc(prev: FormState, info: FccHit): FormState {
  const next = { ...prev };
  const fill = (
    field: "name" | "qth" | "grid" | "state",
    auto: "autoName" | "autoQth" | "autoGrid" | "autoState",
    value: string,
  ) => {
    if (!value) return;
    if (field === "state" && next.stateTouched) return;
    if (!next[field] || next[field] === next[auto]) {
      next[field] = field === "state" ? normalizeState(value) : value;
      next[auto] = next[field];
    }
  };
  fill("name", "autoName", info.name);
  fill("qth", "autoQth", info.qth);
  fill("grid", "autoGrid", info.grid);
  fill("state", "autoState", info.state);
  return next;
}

export function applyQrzToForm(prev: FormState, info: QrzRecord): FormState {
  const next = { ...prev };
  const fill = (
    field: "name" | "qth" | "grid" | "state",
    auto: "autoName" | "autoQth" | "autoGrid" | "autoState",
    value: string,
  ) => {
    if (!value.trim()) return;
    if (field === "state" && next.stateTouched) return;
    if (!next[field] || next[field] === next[auto]) {
      next[field] = field === "state" ? normalizeState(value) : field === "grid" ? value.trim().toUpperCase() : value.trim();
      next[auto] = next[field];
    }
  };
  fill("name", "autoName", info.name);
  fill("qth", "autoQth", info.qth);
  fill("grid", "autoGrid", info.grid);
  fill("state", "autoState", info.state);
  if (!next.countryTouched && info.country.trim()) {
    const entity = entityByName(info.country);
    if (entity) {
      next.country = entity.name;
      next.dxcc = entity.id;
      next.continent = entity.continent;
      next.cqZone = info.cqZone ?? entity.cq;
      next.ituZone = info.ituZone ?? entity.itu;
    } else if (!next.country.trim()) {
      next.country = info.country.trim();
    }
  }
  if (next.cqZone === null && info.cqZone !== null) next.cqZone = info.cqZone;
  if (next.ituZone === null && info.ituZone !== null) next.ituZone = info.ituZone;
  if (info.iota.trim() && (!next.iota || next.iota === next.autoIota)) {
    next.iota = info.iota.trim().toUpperCase();
    next.autoIota = next.iota;
  }
  return next;
}

export function formFromQso(qso: Qso): FormState {
  const hit = lookupCall(qso.call);
  return {
    call: qso.call,
    date: qso.date,
    timeOn: qso.timeOn,
    timeOff: qso.timeOff,
    dateLive: false,
    timeLive: false,
    band: qso.band || "20m",
    freq: qso.freq === null ? "" : String(qso.freq),
    mode: qso.mode || "SSB",
    rstSent: qso.rstSent,
    rstRcvd: qso.rstRcvd,
    exchSent: qso.exchSent ?? "",
    exchRcvd: qso.exchRcvd ?? "",
    name: qso.name,
    qth: qso.qth,
    grid: qso.grid,
    state: qso.state,
    country: qso.country,
    dxcc: qso.dxcc,
    continent: qso.continent,
    cqZone: qso.cqZone,
    ituZone: qso.ituZone,
    comment: qso.comment,
    qslSent: qso.qslSent === "Y",
    qslRcvd: qso.qslRcvd === "Y",
    lotwSent: qso.lotwSent === "Y",
    lotwRcvd: qso.lotwRcvd === "Y",
    eqslSent: qso.eqslSent === "Y",
    eqslRcvd: qso.eqslRcvd === "Y",
    txPower: qso.txPower,
    myRig: qso.myRig ?? "",
    antenna: qso.antenna ?? "",
    iota: qso.iota,
    operator: qso.operator,
    myGrid: qso.myGrid,
    countryTouched: Boolean(qso.country) && hit?.name !== qso.country,
    stateTouched: Boolean(qso.state),
    autoName: "",
    autoQth: "",
    autoGrid: "",
    autoState: "",
    autoIota: "",
  };
}

export function qsoFromForm(form: FormState, existing?: Qso, now = new Date()): Qso {
  const freq = parseFreqMhz(form.freq);
  return {
    id: existing?.id ?? crypto.randomUUID(),
    call: form.call.trim().toUpperCase(),
    date: !existing && form.dateLive ? utcDate(now) : form.date,
    timeOn: !existing && form.timeLive ? utcTime(now) : form.timeOn,
    timeOff: form.timeOff,
    band: form.band,
    freq,
    mode: form.mode,
    rstSent: form.rstSent.trim(),
    rstRcvd: form.rstRcvd.trim(),
    exchSent: form.exchSent.trim(),
    exchRcvd: form.exchRcvd.trim(),
    name: form.name.trim(),
    qth: form.qth.trim(),
    grid: form.grid.trim().toUpperCase(),
    state: normalizeState(form.state),
    country: form.country.trim(),
    dxcc: form.dxcc,
    continent: form.continent,
    cqZone: form.cqZone,
    ituZone: form.ituZone,
    comment: form.comment.trim(),
    qslSent: form.qslSent ? "Y" : "N",
    qslRcvd: form.qslRcvd ? "Y" : "N",
    lotwSent: form.lotwSent ? "Y" : "N",
    lotwRcvd: form.lotwRcvd ? "Y" : "N",
    eqslSent: form.eqslSent ? "Y" : "N",
    eqslRcvd: form.eqslRcvd ? "Y" : "N",
    clublogSent: existing?.clublogSent === "Y" ? "Y" : "N",
    qslshackSent: existing?.qslshackSent === "Y" ? "Y" : "N",
    qrzSent: existing?.qrzSent === "Y" ? "Y" : "N",
    txPower: form.txPower.trim(),
    myRig: form.myRig.trim(),
    antenna: form.antenna.trim(),
    iota: form.iota.trim().toUpperCase(),
    operator: form.operator.trim().toUpperCase(),
    myGrid: form.myGrid.trim().toUpperCase(),
    createdAt: existing?.createdAt ?? now.getTime(),
    updatedAt: now.getTime(),
  };
}

import { entityByName } from "./dxcc.ts";
import { normalizeState } from "./places.ts";
import type { Qso } from "./types.ts";

export type QrzRecord = {
  call: string;
  name: string;
  qth: string;
  state: string;
  grid: string;
  country: string;
  cqZone: number | null;
  ituZone: number | null;
  iota: string;
};

export function applyQrzRecord(qso: Qso, info: QrzRecord, now = Date.now()): Qso {
  const next: Qso = { ...qso, updatedAt: now };
  if (info.name) next.name = info.name;
  if (info.qth) next.qth = info.qth;
  if (info.state) next.state = normalizeState(info.state);
  if (info.grid) next.grid = info.grid.toUpperCase();
  if (info.country) {
    next.country = info.country;
    const entity = entityByName(info.country);
    if (entity) {
      next.dxcc = entity.id;
      next.continent = entity.continent;
      if (info.cqZone === null) next.cqZone = entity.cq;
      if (info.ituZone === null) next.ituZone = entity.itu;
    }
  }
  if (info.cqZone !== null) next.cqZone = info.cqZone;
  if (info.ituZone !== null) next.ituZone = info.ituZone;
  if (info.iota) next.iota = info.iota.toUpperCase();
  return next;
}

export function fillEmptyQrz(qso: Qso, info: QrzRecord, now = Date.now()): Qso | null {
  const next: Qso = { ...qso };
  let changed = false;
  if (!next.name.trim() && info.name.trim()) {
    next.name = info.name.trim();
    changed = true;
  }
  if (!next.qth.trim() && info.qth.trim()) {
    next.qth = info.qth.trim();
    changed = true;
  }
  if (!next.state.trim() && info.state.trim()) {
    next.state = normalizeState(info.state);
    changed = true;
  }
  if (!next.grid.trim() && info.grid.trim()) {
    next.grid = info.grid.toUpperCase();
    changed = true;
  }
  if (!next.country.trim() && info.country.trim()) {
    next.country = info.country;
    changed = true;
    const entity = entityByName(info.country);
    if (entity) {
      if (next.dxcc == null) next.dxcc = entity.id;
      if (!next.continent.trim()) next.continent = entity.continent;
      if (next.cqZone == null && info.cqZone === null) next.cqZone = entity.cq;
      if (next.ituZone == null && info.ituZone === null) next.ituZone = entity.itu;
    }
  }
  if (next.cqZone == null && info.cqZone !== null) {
    next.cqZone = info.cqZone;
    changed = true;
  }
  if (next.ituZone == null && info.ituZone !== null) {
    next.ituZone = info.ituZone;
    changed = true;
  }
  if (!next.iota.trim() && info.iota.trim()) {
    next.iota = info.iota.toUpperCase();
    changed = true;
  }
  if (!changed) return null;
  next.updatedAt = now;
  return next;
}

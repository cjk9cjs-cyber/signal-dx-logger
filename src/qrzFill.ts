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

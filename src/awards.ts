import { AWARD_BANDS } from "./bands.ts";
import { WAS_STATES } from "./places.ts";
import type { Qso } from "./types.ts";

export type BandCell = { worked: boolean; confirmed: boolean };

export type DxccRow = {
  id: number;
  name: string;
  continent: string;
  worked: boolean;
  confirmed: boolean;
  bands: Record<string, BandCell>;
};

export type AwardSummary = {
  dxccWorked: number;
  dxccConfirmed: number;
  wasWorked: number;
  wasConfirmed: number;
  missingStates: string[];
  rows: DxccRow[];
  bandCounts: Record<string, number>;
};

const WAS_CODES = new Set(WAS_STATES.map((state) => state.code));

export function isConfirmed(qso: Qso): boolean {
  return qso.qslRcvd === "Y" || qso.lotwRcvd === "Y" || qso.eqslRcvd === "Y";
}

function wasCode(qso: Qso): string | null {
  if (qso.dxcc === 6) return "AK";
  if (qso.dxcc === 110) return "HI";
  if (qso.dxcc !== 291) return null;
  const state = qso.state.toUpperCase();
  return WAS_CODES.has(state) ? state : null;
}

export function summarizeAwards(qsos: Qso[], entities: { id: number; name: string; continent: string }[]): AwardSummary {
  const rows = new Map<number, DxccRow>();
  for (const entity of entities) {
    const bands: Record<string, BandCell> = {};
    for (const band of AWARD_BANDS) bands[band] = { worked: false, confirmed: false };
    rows.set(entity.id, { id: entity.id, name: entity.name, continent: entity.continent, worked: false, confirmed: false, bands });
  }

  const stateWorked = new Set<string>();
  const stateConfirmed = new Set<string>();
  const bandCounts: Record<string, number> = {};

  for (const qso of qsos) {
    if (qso.band) bandCounts[qso.band] = (bandCounts[qso.band] ?? 0) + 1;
    const confirmed = isConfirmed(qso);
    if (qso.dxcc !== null) {
      const row = rows.get(qso.dxcc);
      if (row) {
        row.worked = true;
        if (confirmed) row.confirmed = true;
        const cell = row.bands[qso.band];
        if (cell) {
          cell.worked = true;
          if (confirmed) cell.confirmed = true;
        }
      }
    }
    const state = wasCode(qso);
    if (state) {
      stateWorked.add(state);
      if (confirmed) stateConfirmed.add(state);
    }
  }

  const list = [...rows.values()];
  return {
    dxccWorked: list.filter((row) => row.worked).length,
    dxccConfirmed: list.filter((row) => row.confirmed).length,
    wasWorked: stateWorked.size,
    wasConfirmed: stateConfirmed.size,
    missingStates: WAS_STATES.filter((state) => !stateWorked.has(state.code)).map((state) => state.code),
    rows: list,
    bandCounts,
  };
}

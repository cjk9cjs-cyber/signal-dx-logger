import { lookupCall, operatorCall } from "./dxcc.ts";
import type { Qso } from "./types.ts";

export type ContactStatus = {
  previous: Qso[];
  pill: "dupe" | "new-dxcc" | "new-band" | "new-mode" | "worked" | "new-call";
  label: string;
  detail: string;
};

function newest(qsos: Qso[]): Qso[] {
  return [...qsos].sort((a, b) => `${b.date}T${b.timeOn}`.localeCompare(`${a.date}T${a.timeOn}`));
}

export function contactStatus(call: string, band: string, mode: string, qsos: Qso[], excludeId?: string): ContactStatus | null {
  const trimmed = call.trim();
  if (trimmed.length < 3 || !/\d/.test(trimmed)) return null;
  const operator = operatorCall(trimmed);
  const previous = newest(
    qsos.filter((qso) => qso.id !== excludeId && operatorCall(qso.call) === operator && operator !== ""),
  );
  const hit = lookupCall(trimmed);
  const entityQsos = hit ? qsos.filter((qso) => qso.id !== excludeId && qso.dxcc === hit.id) : [];
  const dupe = previous.some((qso) => qso.band === band && qso.mode === mode);
  const newEntity = Boolean(hit) && entityQsos.length === 0;
  const newBand = Boolean(hit) && !newEntity && !entityQsos.some((qso) => qso.band === band);
  const newMode =
    Boolean(hit) &&
    !newEntity &&
    !newBand &&
    !entityQsos.some((qso) => qso.band === band && qso.mode === mode);

  let pill: ContactStatus["pill"] = "new-call";
  let label = "New call";
  if (newEntity) {
    pill = "new-dxcc";
    label = "New DXCC";
  } else if (dupe) {
    pill = "dupe";
    label = "Dupe";
  } else if (newBand) {
    pill = "new-band";
    label = "New band";
  } else if (newMode) {
    pill = "new-mode";
    label = "New mode";
  } else if (previous.length > 0) {
    pill = "worked";
    label = "Worked before";
  } else if (entityQsos.length === 0) {
    return null;
  }

  const last = previous[0];
  const detail = last
    ? `${previous.length} QSO${previous.length === 1 ? "" : "s"} · last ${last.date} ${last.timeOn} ${last.band} ${last.mode}`
    : hit
      ? `${hit.name} is not in the log yet`
      : "No earlier QSOs with this call";

  return { previous: previous.slice(0, 4), pill, label, detail };
}

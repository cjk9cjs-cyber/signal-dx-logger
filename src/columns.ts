import type { Qso } from "./types.ts";

export type ColumnId =
  | "date"
  | "time"
  | "timeOff"
  | "call"
  | "mhz"
  | "band"
  | "mode"
  | "sent"
  | "rcvd"
  | "name"
  | "qth"
  | "grid"
  | "state"
  | "flag"
  | "entity"
  | "continent"
  | "cq"
  | "itu"
  | "comment"
  | "power"
  | "radio"
  | "antenna"
  | "operator"
  | "myGrid"
  | "iota"
  | "lotwSent"
  | "lotwRcvd"
  | "qsl";

export type LogColumn = {
  id: ColumnId;
  label: string;
  mono?: boolean;
};

export const LOG_COLUMNS: LogColumn[] = [
  { id: "date", label: "Date", mono: true },
  { id: "time", label: "UTC", mono: true },
  { id: "timeOff", label: "Off", mono: true },
  { id: "call", label: "Call", mono: true },
  { id: "mhz", label: "MHz", mono: true },
  { id: "band", label: "Band" },
  { id: "mode", label: "Mode" },
  { id: "sent", label: "Sent", mono: true },
  { id: "rcvd", label: "Rcvd", mono: true },
  { id: "name", label: "Name" },
  { id: "qth", label: "QTH" },
  { id: "grid", label: "Grid", mono: true },
  { id: "state", label: "State" },
  { id: "flag", label: "Flag" },
  { id: "entity", label: "Country" },
  { id: "continent", label: "Cont" },
  { id: "cq", label: "CQ" },
  { id: "itu", label: "ITU" },
  { id: "comment", label: "Comment" },
  { id: "power", label: "Power" },
  { id: "radio", label: "Radio" },
  { id: "antenna", label: "Antenna" },
  { id: "operator", label: "Operator" },
  { id: "myGrid", label: "My grid", mono: true },
  { id: "iota", label: "IOTA" },
  { id: "lotwSent", label: "LoTW sent" },
  { id: "lotwRcvd", label: "LoTW rcvd" },
  { id: "qsl", label: "QSL" },
];

const KNOWN = new Set<string>(LOG_COLUMNS.map((column) => column.id));

export const DEFAULT_COLUMNS: ColumnId[] = [
  "date",
  "time",
  "call",
  "mhz",
  "band",
  "mode",
  "sent",
  "rcvd",
  "name",
  "state",
  "flag",
  "entity",
  "grid",
  "lotwSent",
  "lotwRcvd",
  "qsl",
];

const STORAGE_KEY = "signal-dx-log-columns";
const LAYOUT_VERSION = 4;
const ADDED_IN_V2: ColumnId[] = ["name", "state", "entity", "lotwSent", "lotwRcvd"];
const MIN_WIDTH = 48;
const MAX_WIDTH = 520;

export const DEFAULT_WIDTHS: Record<ColumnId, number> = {
  date: 108,
  time: 72,
  timeOff: 72,
  call: 112,
  mhz: 84,
  band: 72,
  mode: 76,
  sent: 64,
  rcvd: 64,
  name: 140,
  qth: 140,
  grid: 84,
  state: 120,
  flag: 66,
  entity: 168,
  continent: 64,
  cq: 52,
  itu: 52,
  comment: 220,
  power: 72,
  radio: 150,
  antenna: 150,
  operator: 110,
  myGrid: 88,
  iota: 76,
  lotwSent: 100,
  lotwRcvd: 100,
  qsl: 140,
};

export type ColumnWidths = Partial<Record<ColumnId, number>>;

export function columnById(id: ColumnId): LogColumn {
  return LOG_COLUMNS.find((column) => column.id === id) ?? LOG_COLUMNS[0];
}

function knownIds(value: unknown): ColumnId[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is ColumnId => typeof id === "string" && KNOWN.has(id)))];
}

function withContactColumns(ids: ColumnId[]): ColumnId[] {
  const next = [...ids];
  for (const id of ADDED_IN_V2) {
    if (next.includes(id)) continue;
    const after = id === "lotwRcvd" ? "lotwSent" : id === "lotwSent" ? "entity" : id === "entity" ? "state" : id === "state" ? "name" : "rcvd";
    const index = next.indexOf(after);
    next.splice(index < 0 ? next.length : index + 1, 0, id);
  }
  return next;
}

function withFlagColumn(ids: ColumnId[]): ColumnId[] {
  if (ids.includes("flag")) return ids;
  const next = [...ids];
  const index = next.indexOf("entity");
  next.splice(index < 0 ? next.length : index, 0, "flag");
  return next;
}

function knownWidths(value: unknown): ColumnWidths {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const widths: ColumnWidths = {};
  for (const [id, width] of Object.entries(value)) {
    if (!KNOWN.has(id) || typeof width !== "number" || !Number.isFinite(width)) continue;
    widths[id as ColumnId] = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));
  }
  return widths;
}

export function columnWidth(id: ColumnId, widths: ColumnWidths): number {
  return widths[id] ?? DEFAULT_WIDTHS[id];
}

function savedLayout(): unknown {
  try {
    const fromFile = window.signalDx?.layoutGet?.();
    if (fromFile) return fromFile;
  } catch {
    /* the saved file is read again on the next open */
  }
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "");
  } catch {
    return null;
  }
}

export function loadLayout(): { ids: ColumnId[]; widths: ColumnWidths } {
  try {
    const raw = savedLayout();
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const saved = raw as { v?: unknown; ids?: unknown; widths?: unknown };
      const ids = knownIds(saved.ids);
      const base = ids.length > 0 ? ids : [...DEFAULT_COLUMNS];
      const widths = knownWidths(saved.widths);
      if (saved.v === LAYOUT_VERSION) return { ids: base, widths };
      return { ids: withFlagColumn(withContactColumns(base)), widths };
    }
    const previous = knownIds(raw);
    return { ids: withFlagColumn(withContactColumns(previous.length > 0 ? previous : [...DEFAULT_COLUMNS])), widths: {} };
  } catch {
    return { ids: [...DEFAULT_COLUMNS], widths: {} };
  }
}

export function storeLayout(ids: ColumnId[], widths: ColumnWidths) {
  const layout = { v: LAYOUT_VERSION, ids, widths };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  try {
    window.signalDx?.layoutSet?.(layout);
  } catch {
    /* the layout remains in local storage until the next successful save */
  }
}

export function flushLayout() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "");
    if (raw) window.signalDx?.layoutSet?.(raw);
  } catch {
    /* there is no layout to write yet */
  }
}

export function cellText(id: ColumnId, qso: Qso): string {
  switch (id) {
    case "date":
      return qso.date;
    case "time":
      return qso.timeOn;
    case "timeOff":
      return qso.timeOff;
    case "call":
      return qso.call;
    case "mhz":
      return qso.freq === null ? "" : qso.freq.toFixed(3);
    case "band":
      return qso.band;
    case "mode":
      return qso.mode;
    case "sent":
      return qso.rstSent;
    case "rcvd":
      return qso.rstRcvd;
    case "name":
      return qso.name;
    case "qth":
      return qso.qth;
    case "grid":
      return qso.grid;
    case "state":
      return qso.state;
    case "entity":
      return qso.country;
    case "continent":
      return qso.continent;
    case "cq":
      return qso.cqZone === null ? "" : String(qso.cqZone);
    case "itu":
      return qso.ituZone === null ? "" : String(qso.ituZone);
    case "comment":
      return qso.comment;
    case "power":
      return qso.txPower;
    case "radio":
      return qso.myRig;
    case "antenna":
      return qso.antenna;
    case "operator":
      return qso.operator;
    case "myGrid":
      return qso.myGrid;
    case "iota":
      return qso.iota;
    case "lotwSent":
      return qso.lotwSent === "Y" ? "Yes" : "No";
    case "lotwRcvd":
      return qso.lotwRcvd === "Y" ? "Yes" : "No";
    case "qsl":
      return qslMarks(qso);
    case "flag":
      return "";
    default:
      return "";
  }
}

function qslMarks(qso: Qso): string {
  const marks: string[] = [];
  if (qso.lotwRcvd === "Y") marks.push("LoTW");
  else if (qso.lotwSent === "Y") marks.push("LoTW sent");
  if (qso.qslRcvd === "Y") marks.push("QSL");
  else if (qso.qslSent === "Y") marks.push("QSL sent");
  if (qso.eqslRcvd === "Y") marks.push("eQSL");
  else if (qso.eqslSent === "Y") marks.push("eQSL sent");
  if (qso.clublogSent === "Y") marks.push("Club Log");
  if (qso.qslshackSent === "Y") marks.push("QSL Shack");
  if (qso.qrzSent === "Y") marks.push("QRZ");
  return marks.join(" · ");
}

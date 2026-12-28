import { fromAdifBand, normalizeDate, normalizeTime, parseFreqMhz, toAdifBand } from "./bands.ts";
import { entityById, lookupCall } from "./dxcc.ts";
import type { QslFlag, Qso } from "./types.ts";

function clean(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

function textOf(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return clean(String(value));
}

function field(name: string, value: string | number | null | undefined): string {
  const text = textOf(value);
  if (!text) return "";
  return `<${name}:${text.length}>${text}`;
}

function recordFields(qso: Qso, options: AdifOptions): [string, string][] {
  const fields: [string, string][] = [];
  function add(name: string, value: string | number | null | undefined) {
    const text = textOf(value);
    if (text) fields.push([name, text]);
  }
  function addFlag(name: string, value: QslFlag) {
    if (value === "Y") add(name, "Y");
  }
  add("CALL", qso.call);
  add("QSO_DATE", qso.date.replaceAll("-", ""));
  add("TIME_ON", qso.timeOn.replaceAll(":", ""));
  add("TIME_OFF", qso.timeOff.replaceAll(":", ""));
  add("BAND", qso.band ? toAdifBand(qso.band) : "");
  add("FREQ", qso.freq === null ? "" : qso.freq.toFixed(6).replace(/0+$/, "").replace(/\.$/, ""));
  add("MODE", qso.mode);
  add("RST_SENT", qso.rstSent);
  add("RST_RCVD", qso.rstRcvd);
  add("STX_STRING", qso.exchSent);
  add("SRX_STRING", qso.exchRcvd);
  add("NAME", qso.name);
  add("QTH", qso.qth);
  add("GRIDSQUARE", qso.grid.toUpperCase());
  add("STATE", qso.state);
  add("COUNTRY", qso.country);
  add("DXCC", qso.dxcc ?? "");
  add("CONT", qso.continent);
  add("CQZ", qso.cqZone ?? "");
  add("ITUZ", qso.ituZone ?? "");
  add("COMMENT", qso.comment);
  add("IOTA", qso.iota);
  add("TX_PWR", qso.txPower);
  add("MY_RIG", qso.myRig);
  add("ANTENNA", qso.antenna);
  add("OPERATOR", qso.operator || options.stationCall || "");
  add("STATION_CALLSIGN", qso.operator || options.stationCall || "");
  add("MY_GRIDSQUARE", qso.myGrid.toUpperCase());
  add("APP_EQSL_QTH_NICKNAME", options.qthNickname ?? "");
  addFlag("QSL_SENT", qso.qslSent);
  addFlag("QSL_RCVD", qso.qslRcvd);
  addFlag("LOTW_QSL_SENT", qso.lotwSent);
  addFlag("LOTW_QSL_RCVD", qso.lotwRcvd);
  addFlag("EQSL_QSL_SENT", qso.eqslSent);
  addFlag("EQSL_QSL_RCVD", qso.eqslRcvd);
  return fields;
}

function xmlText(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export type AdifOptions = {
  stationCall?: string;
  header?: Record<string, string>;
  qthNickname?: string;
};

export function exportAdif(qsos: Qso[], options: AdifOptions = {}): string {
  const headerLines = [
    "ADIF export from Signal DX Logbook",
    "<ADIF_VER:5>3.1.4",
    "<PROGRAMID:8>SIGNALDX",
    "<PROGRAMVERSION:6>1.2.10",
  ];
  for (const [name, value] of Object.entries(options.header ?? {})) {
    const line = field(name, value);
    if (line) headerLines.push(line);
  }
  headerLines.push("<EOH>");
  const header = headerLines.join("\r\n");

  const records = qsos.map((qso) => {
    const tags = recordFields(qso, options).map(([name, value]) => field(name, value));
    tags.push("<EOR>");
    return tags.join("");
  });

  return `${header}\r\n${records.join("\r\n")}\r\n`;
}

export function exportAdix(qsos: Qso[], options: AdifOptions = {}): string {
  const header = [
    ["ADIF_VER", "3.1.4"],
    ["PROGRAMID", "SIGNALDX"],
    ["PROGRAMVERSION", "1.2.10"],
    ...Object.entries(options.header ?? {}).filter((entry): entry is [string, string] => Boolean(textOf(entry[1]))),
  ]
    .map(([name, value]) => `<${name}>${xmlText(textOf(value))}</${name}>`)
    .join("");
  const records = qsos
    .map((qso) => {
      const tags = recordFields(qso, options).map(([name, value]) => `<${name}>${xmlText(value)}</${name}>`).join("");
      return `<RECORD>${tags}<EOR/></RECORD>`;
    })
    .join("\r\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\r\n<ADX>\r\n<HEADER>${header}<EOH/></HEADER>\r\n<RECORDS>\r\n${records}\r\n</RECORDS>\r\n</ADX>\r\n`;
}

export function adifHeaderFields(text: string): Record<string, string> {
  const end = text.search(/<EOH>/i);
  if (end < 0) return {};
  return parseRecord(text.slice(0, end));
}

function parseRecord(record: string): Record<string, string> {
  const values: Record<string, string> = {};
  let index = 0;
  while (index < record.length) {
    if (record[index] !== "<") {
      index += 1;
      continue;
    }
    const close = record.indexOf(">", index);
    if (close < 0) break;
    const tag = record.slice(index + 1, close);
    const match = /^([A-Za-z0-9_]+):(\d+)/.exec(tag);
    if (!match) {
      index = close + 1;
      continue;
    }
    const length = Number(match[2]);
    const value = record.slice(close + 1, close + 1 + length);
    values[match[1].toUpperCase()] = value.trim();
    index = close + 1 + length;
  }
  return values;
}

function decodeXml(value: string): string {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function parseAdixRecord(record: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const match of record.matchAll(/<([A-Za-z0-9_]+)(?::[^>]*)?>([^<]*)<\/\1>/g)) {
    const name = match[1].toUpperCase();
    if (name === "RECORD" || name === "EOR") continue;
    values[name] = decodeXml(match[2]).trim();
  }
  return values;
}

function yn(value: string | undefined): QslFlag {
  return value?.toUpperCase() === "Y" ? "Y" : "N";
}

function modeOf(values: Record<string, string>): string {
  const mode = (values.MODE ?? "").toUpperCase();
  const submode = (values.SUBMODE ?? "").toUpperCase();
  if (submode === "FT8" || submode === "FT4") return submode;
  if (mode === "MFSK" && submode) return submode;
  return mode || submode;
}

function qsoFromFields(values: Record<string, string>, now: number): Qso | null {
  const call = (values.CALL ?? "").toUpperCase();
  if (!call) return null;
    const dxccRaw = Number(values.DXCC);
    const known = Number.isInteger(dxccRaw) ? entityById(dxccRaw) : undefined;
    const lookedUp = lookupCall(call);
    const dxcc = known?.id ?? lookedUp?.id ?? null;
    const entity = known ?? (dxcc ? entityById(dxcc) : undefined);
    const freq = parseFreqMhz(values.FREQ ?? "");
    return {
      id: crypto.randomUUID(),
      call,
      date: normalizeDate(values.QSO_DATE ?? ""),
      timeOn: normalizeTime(values.TIME_ON ?? ""),
      timeOff: normalizeTime(values.TIME_OFF ?? ""),
      band: fromAdifBand(values.BAND ?? ""),
      freq,
      mode: modeOf(values),
      rstSent: values.RST_SENT ?? "",
      rstRcvd: values.RST_RCVD ?? "",
      exchSent: values.STX_STRING ?? "",
      exchRcvd: values.SRX_STRING ?? "",
      name: values.NAME ?? "",
      qth: values.QTH ?? "",
      grid: (values.GRIDSQUARE ?? "").toUpperCase(),
      state: (values.STATE ?? "").toUpperCase(),
      country: entity?.name || values.COUNTRY || lookedUp?.name || "",
      dxcc,
      continent: values.CONT || entity?.continent || lookedUp?.continent || "",
      cqZone: numberOrNull(values.CQZ) ?? entity?.cq ?? lookedUp?.cq ?? null,
      ituZone: numberOrNull(values.ITUZ) ?? entity?.itu ?? lookedUp?.itu ?? null,
      comment: values.COMMENT || values.NOTES || "",
      qslSent: yn(values.QSL_SENT),
      qslRcvd: yn(values.QSL_RCVD),
      lotwSent: yn(values.LOTW_QSL_SENT),
      lotwRcvd: yn(values.LOTW_QSL_RCVD),
      eqslSent: yn(values.EQSL_QSL_SENT),
      eqslRcvd: yn(values.EQSL_QSL_RCVD),
      clublogSent: "N",
      qslshackSent: "N",
      qrzSent: "N",
      txPower: values.TX_PWR ?? "",
      myRig: values.MY_RIG ?? "",
      antenna: values.ANTENNA || values.MY_ANTENNA || "",
      iota: values.IOTA ?? "",
      operator: values.OPERATOR ?? "",
      myGrid: (values.MY_GRIDSQUARE ?? "").toUpperCase(),
      createdAt: now,
      updatedAt: now,
    };
}

export function parseAdif(text: string): Qso[] {
  const headerEnd = text.search(/<EOH>/i);
  const body = headerEnd >= 0 ? text.slice(headerEnd + 5) : text;
  const now = Date.now();
  const qsos: Qso[] = [];
  for (const chunk of body.split(/<EOR>/i)) {
    const qso = qsoFromFields(parseRecord(chunk), now);
    if (qso) qsos.push(qso);
  }
  return qsos;
}

export function parseAdix(text: string): Qso[] {
  const now = Date.now();
  const qsos: Qso[] = [];
  for (const match of text.matchAll(/<RECORD\b[^>]*>([\s\S]*?)<\/RECORD>/gi)) {
    const qso = qsoFromFields(parseAdixRecord(match[1] ?? ""), now);
    if (qso) qsos.push(qso);
  }
  return qsos;
}

export function parseLog(text: string): Qso[] {
  const trimmed = text.trimStart();
  if (/<ADX[\s>]/i.test(trimmed) || (/<RECORD[\s>]/i.test(trimmed) && !/<[A-Za-z0-9_]+:\d+/.test(trimmed.slice(0, 8000)))) {
    return parseAdix(text);
  }
  return parseAdif(text);
}

function numberOrNull(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function dupeKey(qso: Pick<Qso, "call" | "date" | "timeOn">): string {
  return `${qso.call.toUpperCase()}|${qso.date}|${qso.timeOn.slice(0, 5)}`;
}

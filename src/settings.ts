import { DEFAULT_CABRILLO } from "./cabrillo.ts";
import type { Settings } from "./types.ts";

const KEY = "signal-dx-settings";

export const DEFAULT_SETTINGS: Settings = {
  myCall: "",
  myGrid: "",
  myName: "",
  myState: "",
  myCountry: "",
  txPower: "",
  myRig: "",
  myAntenna: "",
  lotw: { username: "", password: "", ownCall: "", tqslLocation: "", tqslCall: "", tqslPath: "", tqslPassword: "", lastQsl: "", lastQsoRx: "", uploadMode: "manual" },
  eqsl: { username: "", password: "", qthNickname: "" },
  clublog: { token: "", callsign: "" },
  qslshack: { apiKey: "", stationId: "" },
  qrz: { username: "", password: "", apiKey: "", stationCall: "" },
  cabrillo: { ...DEFAULT_CABRILLO },
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function serviceFields<T extends Record<string, string>>(base: T, value: unknown): T {
  const source = record(value);
  const next = { ...base };
  for (const key of Object.keys(base) as (keyof T)[]) {
    if (typeof source[key as string] === "string") next[key] = source[key as string] as T[keyof T];
  }
  return next;
}

export function settingsFromUnknown(value: unknown): Settings {
  const parsed = record(value);
  return {
    myCall: text(parsed.myCall),
    myGrid: text(parsed.myGrid),
    myName: text(parsed.myName),
    myState: text(parsed.myState),
    myCountry: text(parsed.myCountry),
    txPower: text(parsed.txPower),
    myRig: text(parsed.myRig),
    myAntenna: text(parsed.myAntenna),
    lotw: {
      ...serviceFields(DEFAULT_SETTINGS.lotw, parsed.lotw),
      uploadMode: record(parsed.lotw).uploadMode === "auto" ? "auto" : "manual",
    },
    eqsl: serviceFields(DEFAULT_SETTINGS.eqsl, parsed.eqsl),
    clublog: serviceFields(DEFAULT_SETTINGS.clublog, parsed.clublog),
    qslshack: serviceFields(DEFAULT_SETTINGS.qslshack, parsed.qslshack),
    qrz: serviceFields(DEFAULT_SETTINGS.qrz, parsed.qrz),
    cabrillo: serviceFields(DEFAULT_SETTINGS.cabrillo, parsed.cabrillo),
  };
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return settingsFromUnknown(raw ? JSON.parse(raw) : null);
  } catch {
    return settingsFromUnknown(null);
  }
}

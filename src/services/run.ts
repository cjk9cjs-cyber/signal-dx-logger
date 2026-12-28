import { adifHeaderFields, exportAdif, parseAdif } from "../adif.ts";
import type { LotwSettings, Qso, Settings } from "../types.ts";
import { postService } from "./client.ts";
import { applyEqslInbox, applyLotwConfirmations, applyLotwUploads, findQsoMatch } from "./match.ts";
import { UPLOADS_ENABLED } from "../release.ts";

const BATCH = 500;
const CLUBLOG_BATCH = 100;
const QSLSHACK_BATCH = 20;

export function clublogDateTime(date: string, timeOn: string): string {
  const day = date.replaceAll("-", "");
  const time = timeOn.replaceAll(":", "");
  if (!/^\d{8}$/.test(day) || !/^\d{4,6}$/.test(time)) return "";
  const hh = time.slice(0, 2);
  const mm = time.slice(2, 4);
  const ss = (time.slice(4, 6) || "00").padEnd(2, "0");
  return `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}T${hh}:${mm}:${ss}Z`;
}

export type ServiceAction =
  | { service: "lotw"; action: "test" | "upload" | "confirm" | "verify"; full?: boolean; resend?: boolean }
  | { service: "eqsl"; action: "test" | "upload" | "inbox" }
  | { service: "clublog"; action: "test" | "upload" }
  | { service: "qslshack"; action: "test" | "upload"; selected?: boolean }
  | { service: "qrz"; action: "test" | "upload" };

export type ServiceOutcome = {
  message: string;
  changed: Qso[];
  reply?: string;
  lotw?: Partial<LotwSettings>;
};

export type ServiceProgress = (message: string) => void;

function ready(qso: Qso): boolean {
  return Boolean(qso.call && qso.date && qso.timeOn && qso.band && qso.mode);
}

function pending(qsos: Qso[], flag: "lotwSent" | "eqslSent" | "clublogSent" | "qslshackSent" | "qrzSent"): Qso[] {
  return qsos.filter((qso) => qso[flag] !== "Y" && ready(qso));
}

function stationCall(settings: Settings): string {
  return settings.myCall.trim().toUpperCase();
}

function markSent(qsos: Qso[], ids: string[], flag: "lotwSent" | "eqslSent" | "clublogSent" | "qslshackSent" | "qrzSent", again = false): Qso[] {
  const wanted = new Set(ids);
  const now = Date.now();
  return qsos
    .filter((qso) => wanted.has(qso.id) && (again || qso[flag] !== "Y"))
    .map((qso) => ({ ...qso, [flag]: "Y" as const, updatedAt: now }));
}

function tail(message: string, left: number): string {
  return left > 0 ? `${message} ${left.toLocaleString()} more are still unsent.` : message;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function missingAtLotw(
  batch: Qso[],
  settings: Settings,
  call: string,
  onProgress?: ServiceProgress,
): Promise<{ missing: Qso[]; checked: boolean; reply: string }> {
  const lotw = settings.lotw;
  if (!lotw.username.trim() || !lotw.password) return { missing: batch, checked: false, reply: "" };
  const since = batch.map((qso) => qso.date).sort()[0] || "";
  let reply = "";
  let missing = batch;
  let checked = false;
  // LoTW often lists a new upload a couple of minutes later. Checking for only a few seconds
  // makes a successful upload look missing, and the next auto try then hits a TQSL duplicate.
  const waits = [0, 15000, 30000, 45000, 60000];
  for (let attempt = 0; attempt < waits.length; attempt += 1) {
    if (waits[attempt] > 0) {
      onProgress?.("Waiting for LoTW to list the contact. This can take a couple of minutes. Leave this open.");
      await wait(waits[attempt]);
    } else {
      onProgress?.("Checking LoTW for the uploaded contact…");
    }
    const result = await postService("/api/services/lotw/download", {
      username: lotw.username.trim(),
      password: lotw.password,
      ownCall: call,
      mode: "verify",
      since,
    });
    reply = result.reply ?? "";
    if (!result.ok) continue;
    checked = true;
    const remote = parseAdif(result.adif ?? "");
    const used = new Set<string>();
    const found = new Set<string>();
    for (const record of remote) {
      const hit = findQsoMatch(batch, record, used);
      if (hit) found.add(hit.id);
    }
    missing = batch.filter((qso) => !found.has(qso.id));
    if (missing.length === 0) return { missing, checked: true, reply };
  }
  return { missing, checked, reply };
}

export async function runOnline(action: ServiceAction, settings: Settings, qsos: Qso[], onProgress?: ServiceProgress): Promise<ServiceOutcome> {
  if (action.action === "upload" && !UPLOADS_ENABLED) {
    return { message: "Uploads are off while Signal DX Logbook is in development. Nothing was sent.", changed: [] };
  }
  if (action.service === "lotw") return runLotw(action, settings, qsos, onProgress);
  if (action.service === "eqsl") return runEqsl(action, settings, qsos);
  if (action.service === "clublog") return runClublog(action, settings, qsos);
  if (action.service === "qslshack") return runQslShack(action, settings, qsos);
  return runQrz(action, settings, qsos);
}

async function runLotw(
  action: Extract<ServiceAction, { service: "lotw" }>,
  settings: Settings,
  qsos: Qso[],
  onProgress?: ServiceProgress,
): Promise<ServiceOutcome> {
  const lotw = settings.lotw;
  const call = lotw.ownCall.trim().toUpperCase() || stationCall(settings);
  if (action.action === "upload") {
    if (!call) return { message: "Set your callsign on the Station tab before uploading to LoTW.", changed: [] };
    const waiting = action.resend ? qsos.filter(ready) : pending(qsos, "lotwSent");
    if (waiting.length === 0) {
      return {
        message: action.resend
          ? "Those QSOs need a call, date, time, band, and mode before LoTW can take them."
          : "Every complete QSO is already marked sent to LoTW.",
        changed: [],
      };
    }
    const batch = waiting.slice(0, BATCH);
    const upload = (resend: boolean) => postService("/api/services/lotw/upload", {
      adif: exportAdif(batch, { stationCall: call }),
      location: lotw.tqslLocation,
      certificate: lotw.tqslCall,
      tqslPath: lotw.tqslPath,
      password: lotw.tqslPassword,
      resend,
    });
    onProgress?.("Uploading to LoTW with Trusted QSL…");
    let result = await upload(Boolean(action.resend));
    if (!result.ok) return { message: result.message, reply: result.reply, changed: [] };
    let checked = await missingAtLotw(batch, settings, call, onProgress);
    if (checked.checked && checked.missing.length > 0 && !action.resend) {
      onProgress?.("LoTW has not listed the contact yet. Sending it again…");
      result = await upload(true);
      if (!result.ok) return { message: result.message, reply: result.reply, changed: [] };
      const recheck = await missingAtLotw(checked.missing, settings, call, onProgress);
      if (recheck.checked) checked = recheck;
    }
    const confirmed = batch.filter((qso) => !checked.missing.some((item) => item.id === qso.id));
    if (!checked.checked) {
      const needsLogin = !lotw.username.trim() || !lotw.password;
      return {
        message: needsLogin
          ? "Trusted QSL uploaded the log, but the LoTW username and password are needed to confirm the QSO arrived. The contact was not marked sent."
          : "Trusted QSL uploaded the log, but LoTW could not be checked. The contact was not marked sent.",
        reply: checked.reply || result.reply,
        changed: [],
      };
    }
    if (checked.missing.length > 0) {
      const names = checked.missing.map((qso) => qso.call).join(", ");
      return {
        message: `LoTW has not listed ${names} yet. The ${checked.missing.length === 1 ? "contact was" : "contacts were"} not marked sent.`,
        reply: checked.reply || result.reply,
        changed: markSent(confirmed, confirmed.map((qso) => qso.id), "lotwSent", Boolean(action.resend)),
      };
    }
    const left = waiting.length - batch.length;
    return {
      message: action.resend
        ? left > 0
          ? `${result.message} ${left.toLocaleString()} more selected QSOs are still waiting.`
          : result.message
        : tail(result.message, left),
      reply: result.reply,
      changed: markSent(batch, batch.map((qso) => qso.id), "lotwSent", Boolean(action.resend)),
    };
  }

  if (!lotw.username.trim() || !lotw.password) {
    return { message: "Enter the LoTW username and password first.", changed: [] };
  }
  const mode = action.action === "test" ? "test" : action.action === "verify" ? "verify" : "confirm";
  const since = action.full ? "" : mode === "verify" ? lotw.lastQsoRx : lotw.lastQsl;
  const result = await postService("/api/services/lotw/download", {
    username: lotw.username.trim(),
    password: lotw.password,
    ownCall: call,
    mode,
    since,
  });
  if (!result.ok) return { message: result.message, reply: result.reply, changed: [] };
  if (mode === "test") return { message: result.message, reply: result.reply, changed: [] };

  const remote = parseAdif(result.adif ?? "");
  const header = adifHeaderFields(result.adif ?? "");
  const applied = mode === "verify" ? applyLotwUploads(qsos, remote) : applyLotwConfirmations(qsos, remote);
  const cursor = mode === "verify" ? header.APP_LOTW_LASTQSORX : header.APP_LOTW_LASTQSL;
  const lotwPatch: Partial<LotwSettings> | undefined = cursor
    ? mode === "verify"
      ? { lastQsoRx: cursor }
      : { lastQsl: cursor }
    : undefined;
  const noun = mode === "verify" ? "accepted QSOs" : "confirmations";
  const verb = mode === "verify" ? "marked uploaded" : "updated";
  return {
    message: `LoTW accepted the login. ${remote.length.toLocaleString()} ${noun} downloaded, ${applied.matched.toLocaleString()} matched this log, ${applied.changed.length.toLocaleString()} ${verb}.`,
    reply: result.reply,
    changed: applied.changed,
    lotw: lotwPatch,
  };
}

async function runEqsl(
  action: Extract<ServiceAction, { service: "eqsl" }>,
  settings: Settings,
  qsos: Qso[],
): Promise<ServiceOutcome> {
  const eqsl = settings.eqsl;
  if (!eqsl.username.trim() || !eqsl.password) {
    return { message: "Enter the eQSL username and password first.", changed: [] };
  }
  const call = stationCall(settings) || eqsl.username.trim().toUpperCase();
  if (action.action === "upload") {
    const waiting = pending(qsos, "eqslSent");
    if (waiting.length === 0) return { message: "Every complete QSO is already marked sent to eQSL.", changed: [] };
    const batch = waiting.slice(0, BATCH);
    const result = await postService("/api/services/eqsl/upload", {
      username: eqsl.username.trim(),
      password: eqsl.password,
      adif: exportAdif(batch, { stationCall: call, qthNickname: eqsl.qthNickname.trim() }),
    });
    if (!result.ok) return { message: result.message, changed: [] };
    return { message: tail(result.message, waiting.length - batch.length), changed: markSent(batch, batch.map((qso) => qso.id), "eqslSent") };
  }

  const result = await postService("/api/services/eqsl/inbox", {
    username: eqsl.username.trim(),
    password: eqsl.password,
    nickname: eqsl.qthNickname.trim(),
    mode: action.action === "test" ? "test" : "inbox",
  });
  if (!result.ok || action.action === "test") return { message: result.message, changed: [] };
  const remote = parseAdif(result.adif ?? "");
  const applied = applyEqslInbox(qsos, remote);
  return {
    message: `eQSL accepted the login. ${remote.length.toLocaleString()} inbox cards downloaded, ${applied.matched.toLocaleString()} matched this log, ${applied.changed.length.toLocaleString()} marked received.`,
    changed: applied.changed,
  };
}

async function runClublog(
  action: Extract<ServiceAction, { service: "clublog" }>,
  settings: Settings,
  qsos: Qso[],
): Promise<ServiceOutcome> {
  const clublog = settings.clublog;
  if (!clublog.token.trim().startsWith("cl_")) {
    return { message: "Paste a Club Log API token. In Club Log open Settings, then API, and create a token.", changed: [] };
  }
  const call = clublog.callsign.trim().toUpperCase() || stationCall(settings);
  if (!call) return { message: "Enter the Club Log callsign, or set your callsign on the Station tab.", changed: [] };
  if (action.action === "test") {
    const result = await postService("/api/services/clublog/test", {
      token: clublog.token.trim(),
      callsign: call,
    });
    return { message: result.message, changed: [] };
  }
  const waiting = pending(qsos, "clublogSent");
  if (waiting.length === 0) return { message: "Every complete QSO is already marked sent to Club Log.", changed: [] };
  const batch = waiting.slice(0, CLUBLOG_BATCH);
  const result = await postService("/api/services/clublog/upload", {
    token: clublog.token.trim(),
    callsign: call,
    qsos: batch.map((qso) => {
      const item: Record<string, string | number> = {
        id: qso.id,
        dxcall: qso.call.trim().toUpperCase(),
        datetime: clublogDateTime(qso.date, qso.timeOn),
        band: qso.band.trim(),
        mode: qso.mode.trim().toUpperCase(),
      };
      if (qso.freq !== null && qso.freq > 0) item.freq = qso.freq;
      if (qso.rstSent.trim()) item.rst_sent = qso.rstSent.trim();
      if (qso.rstRcvd.trim()) item.rst_rcvd = qso.rstRcvd.trim();
      if (qso.grid.trim()) item.grid = qso.grid.trim().toUpperCase();
      const operator = qso.operator.trim().toUpperCase() || call;
      if (operator) item.operator = operator;
      return item;
    }),
  });
  const sentIds = result.sentIds ?? [];
  const changed = markSent(batch, sentIds, "clublogSent");
  const left = sentIds.length === batch.length ? waiting.length - batch.length : 0;
  return { message: tail(result.message, left), changed };
}

async function runQslShack(
  action: Extract<ServiceAction, { service: "qslshack" }>,
  settings: Settings,
  qsos: Qso[],
): Promise<ServiceOutcome> {
  const shack = settings.qslshack;
  if (!shack.apiKey.trim()) {
    return { message: "Paste the QSL Shack API key. In QSL Shack open Logbook Settings, then Logging Software, and make a key.", changed: [] };
  }
  if (!/^\d+$/.test(shack.stationId.trim())) {
    return { message: "Enter the Station ID shown beside that QSL Shack logbook.", changed: [] };
  }
  if (action.action === "test") {
    const result = await postService("/api/services/qslshack/test", {
      key: shack.apiKey.trim(),
      stationId: shack.stationId.trim(),
    });
    return { message: result.message, changed: [] };
  }
  const call = stationCall(settings);
  if (!call) return { message: "Set your callsign on the Station tab before sending to QSL Shack.", changed: [] };
  const waiting = action.selected ? qsos.filter((qso) => ready(qso)) : pending(qsos, "qslshackSent");
  if (waiting.length === 0) {
    return {
      message: action.selected
        ? "Those QSOs need a call, date, time, band, and mode before QSL Shack can take them."
        : "Every complete QSO is already marked sent to QSL Shack.",
      changed: [],
    };
  }
  const batch = waiting.slice(0, QSLSHACK_BATCH);
  const result = await postService("/api/services/qslshack/upload", {
    key: shack.apiKey.trim(),
    stationId: shack.stationId.trim(),
    records: batch.map((qso) => ({ id: qso.id, adif: exportAdif([qso], { stationCall: call }) })),
  });
  const changed = markSent(batch, result.sentIds ?? [], "qslshackSent", Boolean(action.selected));
  return { message: tail(result.message, waiting.length - batch.length), changed };
}

async function runQrz(
  action: Extract<ServiceAction, { service: "qrz" }>,
  settings: Settings,
  qsos: Qso[],
): Promise<ServiceOutcome> {
  const qrz = settings.qrz;
  if (!qrz.apiKey.trim()) {
    return { message: "Paste the QRZ Logbook API key from QRZ.com, under Settings, then Logbook.", changed: [] };
  }
  if (action.action === "test") {
    const result = await postService("/api/services/qrz/test", { apiKey: qrz.apiKey.trim() });
    return { message: result.message, changed: [] };
  }
  const call = qrz.stationCall.trim().toUpperCase() || stationCall(settings);
  if (!call) return { message: "Enter the QRZ station callsign, or set your callsign on the Station tab.", changed: [] };
  const waiting = pending(qsos, "qrzSent");
  if (waiting.length === 0) return { message: "Every complete QSO is already marked sent to QRZ.", changed: [] };
  const batch = waiting.slice(0, BATCH);
  const result = await postService("/api/services/qrz/upload", {
    apiKey: qrz.apiKey.trim(),
    records: batch.map((qso) => ({ id: qso.id, adif: exportAdif([qso], { stationCall: call }) })),
  });
  const changed = markSent(batch, result.sentIds ?? [], "qrzSent");
  return { message: tail(result.message, waiting.length - batch.length), changed };
}

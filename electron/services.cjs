const { execFile } = require("node:child_process");
const { access, mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const { homedir, tmpdir } = require("node:os");
const { basename, delimiter, join } = require("node:path");

const USER_AGENT = "SignalDX/1.2.10 (desktop logbook)";

function str(value) {
  return typeof value === "string" ? value.trim() : "";
}

function fail(message) {
  return { ok: false, message };
}

function redact(text, secrets) {
  let out = String(text);
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length >= 3) out = out.split(secret).join("••••");
  }
  return out;
}

function stripHtml(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clip(text, secrets) {
  return redact(stripHtml(text), secrets).slice(0, 320);
}

function sinceValue(value) {
  const text = str(value).replace("T", " ");
  return /^\d{4}-\d{2}-\d{2}(?: \d{2}:\d{2}:\d{2})?$/.test(text) ? text : "";
}

function callsign(value) {
  const call = str(value).toUpperCase();
  return /^[A-Z0-9/]{3,20}$/.test(call) ? call : "";
}

function tooBig(value) {
  return typeof value === "string" && value.length > 15_000_000;
}

function parseQuery(text) {
  const out = {};
  for (const part of String(text).split("&")) {
    if (!part) continue;
    const split = part.indexOf("=");
    const key = decodeURIComponent((split < 0 ? part : part.slice(0, split)).replace(/\+/g, " ")).toUpperCase();
    const value = decodeURIComponent((split < 0 ? "" : part.slice(split + 1)).replace(/\+/g, " "));
    out[key] = value;
  }
  return out;
}

function isTqslPath(file) {
  const name = basename(file).toLowerCase();
  return name === "tqsl.exe" || name === "tqsl";
}

async function findTqsl(preferred) {
  const named = process.platform === "win32" ? "tqsl.exe" : "tqsl";
  const extra = process.platform === "win32"
    ? ["C:\\Program Files\\TrustedQSL\\tqsl.exe", "C:\\Program Files (x86)\\TrustedQSL\\tqsl.exe"]
    : ["/usr/local/bin/tqsl", "/opt/homebrew/bin/tqsl"];
  const fromPath = (process.env.PATH || "").split(delimiter).filter(Boolean).map((dir) => join(dir, named));
  const candidates = [preferred, ...extra, ...fromPath].filter((file) => typeof file === "string" && file && isTqslPath(file));
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      /* try the next location */
    }
  }
  return null;
}

function stationDataFile() {
  if (process.platform === "win32") {
    return join(process.env.APPDATA || join(homedir(), "AppData", "Roaming"), "TrustedQSL", "station_data");
  }
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "TrustedQSL", "station_data");
  return join(homedir(), ".tqsl", "station_data");
}

async function readStationLocations() {
  let text = "";
  try {
    text = await readFile(stationDataFile(), "utf8");
  } catch {
    return [];
  }
  const names = [];
  for (const match of text.matchAll(/<StationData\b[^>]*\bname="([^"]+)"/gi)) {
    const name = match[1].trim().slice(0, 80);
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

async function chooseTqsl() {
  const { BrowserWindow, dialog } = require("electron");
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  const picked = await dialog.showOpenDialog(win, {
    title: "Find Trusted QSL",
    properties: ["openFile"],
    filters: [{ name: "Trusted QSL", extensions: process.platform === "win32" ? ["exe"] : ["*"] }],
  });
  const file = picked.canceled ? "" : picked.filePaths[0] || "";
  if (!file) return "";
  if (!isTqslPath(file)) return "";
  try {
    await access(file);
    return file;
  } catch {
    return "";
  }
}

function trustedQslDir() {
  if (process.platform === "win32") {
    return join(process.env.APPDATA || join(homedir(), "AppData", "Roaming"), "TrustedQSL");
  }
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "TrustedQSL");
  return join(homedir(), ".tqsl");
}

function certificateDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

async function readCertificates() {
  let text = "";
  try {
    text = await readFile(join(trustedQslDir(), "certs", "user"), "utf8");
  } catch {
    return [];
  }
  const { X509Certificate } = require("node:crypto");
  const blocks = text.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g) || [];
  const certificates = [];
  for (const block of blocks) {
    try {
      const cert = new X509Certificate(block);
      const call = /1\.3\.6\.1\.4\.1\.12348\.1\.1=([A-Z0-9/]+)/i.exec(cert.subject)?.[1]?.toUpperCase() || "";
      const name = /CN=([^,\n]+)/.exec(cert.subject)?.[1]?.trim() || "";
      const expires = certificateDate(cert.validTo);
      if (!call) continue;
      const existing = certificates.find((item) => item.call === call);
      if (!existing || expires > existing.expires) {
        if (existing) certificates.splice(certificates.indexOf(existing), 1);
        certificates.push({ call, name, expires });
      }
    } catch {
      /* skip a certificate TQSL cannot use */
    }
  }
  return certificates;
}

async function lotwLocations(body) {
  let found = await findTqsl(str(body.path));
  if (body.browse) {
    const picked = await chooseTqsl();
    if (picked) found = picked;
  }
  const locations = await readStationLocations();
  const certificates = await readCertificates();
  if (!found && locations.length === 0 && certificates.length === 0) {
    return fail("Trusted QSL was not found. Install it from ARRL, or choose tqsl.exe.");
  }
  if (body.browse && !found) return fail("Choose tqsl.exe from the Trusted QSL folder.");
  const locationCount = locations.length === 1 ? "1 station location" : `${locations.length} station locations`;
  const certificateCount = certificates.length === 0
    ? "No callsign certificate is installed in Trusted QSL."
    : certificates.length === 1
      ? `Certificate ${certificates[0].call}.`
      : `${certificates.length} certificates.`;
  return {
    ok: true,
    message: `${found ? "Found Trusted QSL. " : ""}${locationCount}. ${certificateCount}`,
    locations,
    certificates,
    path: found || "",
  };
}

function runFile(file, args) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout: 120_000, windowsHide: true, maxBuffer: 2_000_000 }, (error, stdout, stderr) => {
      if (error && typeof error.code !== "number") {
        reject(error);
        return;
      }
      resolve({
        code: error && typeof error.code === "number" ? error.code : 0,
        output: `${stdout || ""}\n${stderr || ""}`.trim(),
      });
    });
  });
}

function lotwReply(text, secrets) {
  const clean = clip(String(text), secrets);
  const end = clean.search(/<EOH>/i);
  const head = (end >= 0 ? clean.slice(0, end) : clean).trim();
  const tagAt = head.indexOf("<");
  const prose = (tagAt >= 0 ? head.slice(0, tagAt) : head).replace(/\s+/g, " ").trim();
  const fields = [];
  for (const match of head.matchAll(/<(APP_LoTW_[A-Za-z0-9_]+):(\d+)>([\s\S]*?)(?=<|$)/gi)) {
    const length = Number(match[2]);
    fields.push(`${match[1]}: ${match[3].slice(0, length).trim()}`);
  }
  return [prose, fields.join("\n")].filter(Boolean).join("\n").slice(0, 8000);
}

async function lotwDownload(body) {
  const username = str(body.username);
  const password = str(body.password);
  if (!username || !password) return fail("Enter the LoTW username and password first.");
  const mode = body.mode === "verify" || body.mode === "test" ? body.mode : "confirm";
  const url = new URL("https://lotw.arrl.org/lotwuser/lotwreport.adi");
  url.searchParams.set("login", username);
  url.searchParams.set("password", password);
  url.searchParams.set("qso_query", "1");
  url.searchParams.set("qso_qsl", mode === "verify" ? "no" : "yes");
  url.searchParams.set("qso_qsldetail", "yes");
  url.searchParams.set("qso_mydetail", "yes");
  url.searchParams.set("qso_withown", "yes");
  const ownCall = callsign(body.ownCall);
  if (ownCall) url.searchParams.set("qso_owncall", ownCall);
  // An omitted date is not the full log. LoTW then returns only records newer than
  // the last query from any program, which can be a single new confirmation.
  const since = mode === "test" ? "2099-01-01" : sinceValue(body.since) || "1900-01-01";
  if (mode === "verify") url.searchParams.set("qso_qsorxsince", since);
  else url.searchParams.set("qso_qslsince", since);

  let response;
  try {
    response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(90_000) });
  } catch {
    return fail("Could not reach LoTW.");
  }
  const text = await response.text();
  const secrets = [password, username];
  const reply = lotwReply(text, secrets);
  if (!/<EOH>/i.test(text)) {
    const plain = clip(text, secrets);
    if (/password|user ?name|login|denied|invalid|incorrect/i.test(plain)) {
      return { ...fail("LoTW did not accept that username and password."), reply };
    }
    return { ...fail(plain || "LoTW did not return a log."), reply };
  }
  if (mode === "test") return { ok: true, message: "LoTW accepted the username and password.", reply };
  return { ok: true, message: "Downloaded.", adif: text, reply };
}

async function lotwUpload(body) {
  const adif = str(body.adif);
  if (!adif) return fail("There are no QSOs to upload.");
  if (tooBig(adif)) return fail("That upload is larger than 15 MB. Upload again to send the next batch.");
  const tqsl = await findTqsl(str(body.tqslPath));
  if (!tqsl) {
    return fail("Trusted QSL is not installed. Install TQSL from ARRL, then upload again. Export ADIF if you want to sign the file yourself.");
  }
  const location = str(body.location).replace(/[\r\n]/g, "").slice(0, 80);
  const password = str(body.password).replace(/[\r\n]/g, "").slice(0, 80);
  const dir = await mkdtemp(join(tmpdir(), "signaldx-"));
  try {
    const file = join(dir, "upload.adi");
    await writeFile(file, adif, "utf8");
    const args = ["-q", "-x", "-u", "-a", body.resend ? "all" : "compliant", "-d"];
    const installed = await readCertificates();
    const certificate = callsign(body.certificate) || (installed.length === 1 ? installed[0].call : "");
    if (!certificate && installed.length > 1) {
      return fail(`Choose the TQSL certificate. Trusted QSL has ${installed.map((item) => item.call).join(", ")}.`);
    }
    if (certificate && installed.length > 0 && !installed.some((item) => item.call === certificate)) {
      return fail(`Trusted QSL has no certificate for ${certificate}. It has ${installed.map((item) => item.call).join(", ")}.`);
    }
    if (certificate) args.push("-c", certificate);
    if (location) args.push("-l", location);
    if (password) args.push("-p", password);
    args.push(file);
    const result = await runFile(tqsl, args);
    const reply = redact(result.output, [password]).slice(0, 16000);
    if (result.code === 0) {
      return { ok: true, message: "Trusted QSL signed the log and uploaded it to LoTW.", reply };
    }
    // 8 = every QSO was already in the TQSL upload log. 9 = some were uploaded and some were skipped as duplicates.
    if (result.code === 8 || result.code === 9) {
      return {
        ok: true,
        duplicate: true,
        message: result.code === 9
          ? "Trusted QSL uploaded the new contacts. Some were already in its upload log."
          : "Trusted QSL already had these contacts in its upload log.",
        reply,
      };
    }
    return { ...fail(reply || `Trusted QSL exited with code ${result.code}.`), reply };
  } catch {
    return fail("Trusted QSL could not be started. Check that TQSL is installed.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function safeEqslUrl(href, base) {
  try {
    const url = new URL(href, base);
    const host = url.hostname.toLowerCase();
    if (host !== "eqsl.cc" && host !== "www.eqsl.cc") return null;
    url.protocol = "https:";
    return url.toString();
  } catch {
    return null;
  }
}

async function fetchEqsl(url, secrets) {
  let current = url;
  for (let hop = 0; hop < 3; hop += 1) {
    const response = await fetch(current, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "manual",
      signal: AbortSignal.timeout(90_000),
    });
    if (response.status >= 300 && response.status < 400) {
      const next = safeEqslUrl(response.headers.get("location") || "", current);
      if (!next) return fail("eQSL redirected off its own site.");
      current = next;
      continue;
    }
    const body = await response.text();
    if (!response.ok) return fail(clip(body, secrets) || `eQSL returned ${response.status}.`);
    return { ok: true, body };
  }
  return fail("eQSL redirected too many times.");
}

async function eqslUpload(body) {
  const username = str(body.username);
  const password = str(body.password);
  const adif = typeof body.adif === "string" ? body.adif : "";
  if (!username || !password) return fail("Enter the eQSL username and password first.");
  if (!adif.trim()) return fail("There are no QSOs to upload.");
  if (tooBig(adif)) return fail("That upload is larger than 15 MB. Upload again to send the next batch.");
  const form = new FormData();
  form.append("EQSL_USER", username);
  form.append("EQSL_PSWD", password);
  form.append("Filename", new Blob([adif], { type: "text/plain" }), "signal-dx.adi");
  let response;
  try {
    response = await fetch("https://www.eQSL.cc/qslcard/ImportADIF.cfm", {
      method: "POST",
      headers: { "User-Agent": USER_AGENT },
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    return fail("Could not reach eQSL.");
  }
  const text = clip(await response.text(), [password, username]);
  const added = text.match(/Result:\s*(\d+)\s+out of\s+(\d+)/i);
  if (!added) {
    if (/password|callsign|no such|denied|invalid/i.test(text)) return fail("eQSL did not accept that username and password.");
    return fail(text || "eQSL did not return a result.");
  }
  const duplicates = (text.match(/duplicate/gi) || []).length;
  return {
    ok: true,
    message: `eQSL added ${added[1]} of ${added[2]} QSOs${duplicates ? `, ${duplicates} already in the Outbox` : ""}.`,
  };
}

async function eqslInbox(body) {
  const username = str(body.username);
  const password = str(body.password);
  if (!username || !password) return fail("Enter the eQSL username and password first.");
  const url = new URL("https://www.eqsl.cc/qslcard/DownloadInBox.cfm");
  url.searchParams.set("UserName", username);
  url.searchParams.set("Password", password);
  const nickname = str(body.nickname);
  if (nickname) url.searchParams.set("QTHNickname", nickname);
  if (body.mode === "test") url.searchParams.set("RcvdSince", "209901010000");
  let page;
  try {
    page = await fetchEqsl(url.toString(), [password, username]);
  } catch {
    return fail("Could not reach eQSL.");
  }
  if (!page.ok) return page;
  const html = page.body;
  if (/<EOH>/i.test(html) || /<CALL:/i.test(html)) {
    if (body.mode === "test") return { ok: true, message: "eQSL accepted the username and password." };
    return { ok: true, message: "Downloaded.", adif: html };
  }
  const plain = clip(html, [password, username]);
  if (!/ADIF log file has been built/i.test(html)) {
    if (/password|callsign|no such|denied|invalid/i.test(plain)) return fail("eQSL did not accept that username and password.");
    return fail(plain || "eQSL did not accept those credentials.");
  }
  if (body.mode === "test") return { ok: true, message: "eQSL accepted the username and password." };
  const href = html.match(/href="([^"]+\.adi[^"]*)"/i)?.[1];
  const fileUrl = href ? safeEqslUrl(href, "https://www.eqsl.cc/qslcard/DownloadInBox.cfm") : null;
  if (!fileUrl) return fail("eQSL built an inbox file but did not provide a download link.");
  let file;
  try {
    file = await fetchEqsl(fileUrl, [password, username]);
  } catch {
    return fail("Could not download the eQSL inbox.");
  }
  if (!file.ok) return file;
  return { ok: true, message: "Downloaded.", adif: file.body };
}

function clublogAccount(body) {
  return { token: str(body.token), call: callsign(body.callsign) };
}

function clublogReady(account) {
  if (!account.token.startsWith("cl_")) {
    return fail("Paste a Club Log API token. In Club Log open Settings, then API, and create a token.");
  }
  if (!account.call) return fail("Enter the Club Log callsign.");
  return null;
}

function clublogAgent(call) {
  return `SignalDX/1.2.10 (${call})`;
}

async function clublogFetch(account, path, options = {}) {
  const headers = {
    Authorization: `Bearer ${account.token}`,
    "User-Agent": clublogAgent(account.call),
    Accept: "application/json",
  };
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(`https://clublog.org/api/v1${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(options.timeout || 30_000),
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return {
    status: response.status,
    json,
    text: clip(text, [account.token]),
    retryAfter: response.headers.get("retry-after"),
  };
}

function clublogErrorMessage(result) {
  const message = result.json?.error?.message || result.json?.message || "";
  if (result.status === 401) return "Club Log did not accept that token. Create a new one under Settings, then API.";
  if (result.status === 403) return message || "That callsign is not on this Club Log account.";
  if (result.status === 429) {
    const seconds = Number(result.retryAfter || result.json?.error?.details?.retry_after);
    if (Number.isFinite(seconds) && seconds > 0) {
      return `Club Log asked the logbook to wait ${Math.ceil(seconds)} seconds before the next upload.`;
    }
    return "Club Log asked the logbook to wait before the next upload.";
  }
  return message || result.text || `Club Log returned ${result.status}.`;
}

function clublogKept(status, message) {
  if (/dropped/i.test(message || "")) return false;
  return status === "created" || status === "duplicate" || status === "updated";
}

function clublogContact(call, item) {
  const dxcall = callsign(item?.dxcall);
  const datetime = str(item?.datetime);
  const band = str(item?.band);
  const mode = str(item?.mode).toUpperCase();
  if (!dxcall || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(datetime) || !band || !mode) return null;
  const qso = { call, dxcall, datetime, band, mode };
  const freq = Number(item?.freq);
  if (Number.isFinite(freq) && freq > 0) qso.freq = freq;
  for (const key of ["rst_sent", "rst_rcvd", "grid", "operator"]) {
    const value = str(item?.[key]);
    if (value) qso[key] = key === "grid" || key === "operator" ? value.toUpperCase() : value;
  }
  return qso;
}

async function clublogTest(body) {
  const account = clublogAccount(body);
  const blocked = clublogReady(account);
  if (blocked) return blocked;
  let result;
  try {
    result = await clublogFetch(account, `/dxcc/lookup?call=${encodeURIComponent(account.call)}`);
  } catch {
    return fail("Could not reach Club Log.");
  }
  if (result.status === 200 && result.json && !result.json.error) {
    return { ok: true, message: "Club Log accepted the token." };
  }
  return fail(clublogErrorMessage(result));
}

function clublogSingleResult(id, result) {
  if (result.status !== 200 && result.status !== 201) return fail(clublogErrorMessage(result));
  const status = str(result.json?.status);
  const message = str(result.json?.message);
  if (!clublogKept(status, message)) return fail(message || "Club Log did not keep that contact.");
  const warning = str(result.json?.warning);
  const kept = status === "created" ? "Club Log stored the contact." : status === "updated" ? "Club Log updated the contact." : "Club Log already had that contact.";
  return { ok: true, message: warning ? `${kept} ${warning}` : message || kept, sentIds: [id] };
}

function clublogBatchResult(prepared, result) {
  if (result.status !== 200) return fail(clublogErrorMessage(result));
  const rows = Array.isArray(result.json?.results) ? result.json.results : [];
  const sentIds = [];
  const problems = [];
  rows.forEach((row, index) => {
    const message = str(row?.message);
    const status = str(row?.status);
    if (clublogKept(status, message)) {
      const id = prepared[index]?.id;
      if (id) sentIds.push(id);
      return;
    }
    if (problems.length < 3 && (message || status)) problems.push(message || status);
  });
  if (sentIds.length === 0) return fail(problems[0] || "Club Log did not accept those contacts.");
  const skipped = prepared.length - sentIds.length;
  return {
    ok: true,
    message: `Club Log accepted ${sentIds.length} contact${sentIds.length === 1 ? "" : "s"}${skipped ? `, ${skipped} were not accepted` : ""}${problems.length ? `. ${problems.join(" ")}` : ""}.`,
    sentIds,
  };
}

async function clublogUpload(body) {
  const account = clublogAccount(body);
  const blocked = clublogReady(account);
  if (blocked) return blocked;
  const items = Array.isArray(body.qsos) ? body.qsos.slice(0, 100) : [];
  const prepared = [];
  for (const item of items) {
    const id = str(item?.id);
    const qso = clublogContact(account.call, item);
    if (!id || !qso) continue;
    prepared.push({ id, qso });
  }
  if (prepared.length === 0) return fail("There are no QSOs to upload.");
  let result;
  try {
    if (prepared.length === 1) {
      result = await clublogFetch(account, "/qso", { method: "POST", body: prepared[0].qso });
      return clublogSingleResult(prepared[0].id, result);
    }
    result = await clublogFetch(account, "/qso/batch", {
      method: "POST",
      body: { qsos: prepared.map((item) => item.qso) },
      timeout: 60_000,
    });
  } catch {
    return fail("Could not reach Club Log.");
  }
  return clublogBatchResult(prepared, result);
}

async function qrzRequest(apiKey, fields) {
  const body = new URLSearchParams();
  body.set("KEY", apiKey);
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  const response = await fetch("https://logbook.qrz.com/api", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
    body,
    signal: AbortSignal.timeout(60_000),
  });
  const text = await response.text();
  return { status: response.status, parsed: parseQuery(text), raw: clip(text, [apiKey]) };
}

let qrzSession = { username: "", key: "" };

function xmlSection(xml, name) {
  const block = String(xml).match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i"));
  if (!block) return {};
  const fields = {};
  for (const match of block[1].matchAll(/<([A-Za-z0-9_]+)>([^<]*)<\/\1>/g)) {
    fields[match[1].toLowerCase()] = match[2]
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&quot;", "\"")
      .replaceAll("&apos;", "'")
      .replaceAll("&amp;", "&")
      .trim();
  }
  return fields;
}

async function qrzXml(params) {
  const url = new URL("https://xmldata.qrz.com/xml/current/");
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
  return response.text();
}

async function qrzSessionKey(username, password, refresh) {
  if (!refresh && qrzSession.username === username && qrzSession.key) return qrzSession.key;
  const text = await qrzXml({ username, password });
  const session = xmlSection(text, "Session");
  if (!session.key) {
    qrzSession = { username: "", key: "" };
    throw new Error(session.error || "QRZ did not accept that username and password.");
  }
  qrzSession = { username, key: session.key };
  return session.key;
}

function qrzRecord(call, info) {
  const zone = (value) => {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : null;
  };
  const name = [info.fname, info.name].filter(Boolean).join(" ").trim();
  return {
    call,
    name,
    qth: info.addr2 || info.addr1 || "",
    state: info.state || "",
    grid: (info.grid || "").toUpperCase(),
    country: info.country || "",
    cqZone: zone(info.cqzone),
    ituZone: zone(info.ituzone),
    iota: (info.iota || "").toUpperCase(),
  };
}

async function qrzLookup(body) {
  const username = str(body.username);
  const password = str(body.password);
  if (!username || !password) {
    return fail("Enter your QRZ username and password on the QRZ tab. Callsign lookup uses that login.");
  }
  const calls = [...new Set((Array.isArray(body.calls) ? body.calls : []).map((call) => str(call).toUpperCase()).filter(Boolean))].slice(0, 150);
  if (calls.length === 0) return fail("Select one or more QSOs first.");
  let key;
  try {
    key = await qrzSessionKey(username, password, false);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Could not reach QRZ.");
  }
  const records = [];
  const missing = [];
  for (const call of calls) {
    let text;
    try {
      text = await qrzXml({ s: key, callsign: call });
    } catch {
      return { ok: records.length > 0, message: `QRZ stopped after ${records.length} callsigns. Could not reach QRZ.`, records };
    }
    let info = xmlSection(text, "Callsign");
    const session = xmlSection(text, "Session");
    if (!info.call && /session|timeout|invalid/i.test(session.error || "")) {
      try {
        key = await qrzSessionKey(username, password, true);
        text = await qrzXml({ s: key, callsign: call });
        info = xmlSection(text, "Callsign");
      } catch (error) {
        return fail(error instanceof Error ? error.message : "QRZ did not accept that username and password.");
      }
    }
    if (info.call) records.push(qrzRecord(call, info));
    else missing.push(call);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const missed = missing.length ? ` ${missing.length} callsigns were not found.` : "";
  return { ok: true, message: `QRZ returned ${records.length} callsigns.${missed}`, records };
}

async function qrzTest(body) {
  const apiKey = str(body.apiKey);
  if (!apiKey) return fail("Paste the QRZ Logbook API key first.");
  let result;
  try {
    result = await qrzRequest(apiKey, { ACTION: "STATUS" });
  } catch {
    return fail("Could not reach QRZ.");
  }
  if (result.parsed.RESULT === "OK") return { ok: true, message: "QRZ accepted the Logbook API key." };
  if (/key|auth|denied|invalid|subscriber/i.test(result.parsed.REASON || result.raw)) {
    return fail(result.parsed.REASON || "QRZ did not accept that Logbook API key.");
  }
  return fail(result.parsed.REASON || result.raw || "QRZ did not accept that Logbook API key.");
}

async function qrzUpload(body) {
  const apiKey = str(body.apiKey);
  if (!apiKey) return fail("Paste the QRZ Logbook API key first.");
  const records = Array.isArray(body.records) ? body.records.slice(0, 500) : [];
  if (records.length === 0) return fail("There are no QSOs to upload.");
  const sentIds = [];
  const problems = [];
  for (const record of records) {
    const id = str(record?.id);
    const adif = typeof record?.adif === "string" ? record.adif : "";
    if (!id || !adif) continue;
    let result;
    try {
      result = await qrzRequest(apiKey, { ACTION: "INSERT", ADIF: adif });
    } catch {
      return { ok: sentIds.length > 0, message: `QRZ stopped after ${sentIds.length} QSOs. Could not reach QRZ.`, sentIds };
    }
    const reason = result.parsed.REASON || "";
    if (result.parsed.RESULT === "OK" || /duplicate|already/i.test(reason)) {
      sentIds.push(id);
      continue;
    }
    if (/key|auth|denied|invalid/i.test(reason) || result.status === 401) {
      return { ok: false, message: reason || "QRZ did not accept that Logbook API key.", sentIds };
    }
    if (problems.length < 3 && reason) problems.push(reason);
  }
  if (sentIds.length === 0) return fail(problems[0] || "QRZ did not accept those QSOs.");
  const skipped = records.length - sentIds.length;
  return {
    ok: true,
    message: `QRZ accepted ${sentIds.length} QSOs${skipped ? `, ${skipped} were not accepted` : ""}${problems.length ? `. ${problems.join(" ")}` : ""}.`,
    sentIds,
  };
}

function qslshackAccount(body) {
  return { key: str(body.key), stationId: str(body.stationId) };
}

function qslshackReady(account) {
  if (!account.key) return fail("Paste the QSL Shack API key. In QSL Shack open Logbook Settings, then Logging Software, and make a key.");
  if (!/^\d+$/.test(account.stationId)) return fail("Enter the Station ID shown beside that QSL Shack logbook.");
  return null;
}

async function qslshackFetch(path, options = {}) {
  const response = await fetch(`https://qslshack.com/api${path}`, {
    method: options.method || "GET",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  return { status: response.status, json, text };
}

function qslshackMessage(result, key, fallback) {
  const raw = result.json?.message || result.json?.error || result.json?.reason || "";
  const message = typeof raw === "string" ? raw : "";
  if (result.status === 401) return "QSL Shack did not accept that key. Make a new key under Logbook Settings, then Logging Software.";
  if (result.status === 403) return clip(message || "That key cannot send to this logbook.", [key]);
  return clip(message || fallback, [key]);
}

function qslshackStations(json) {
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.stations)) return json.stations;
  if (Array.isArray(json?.data)) return json.data;
  return [];
}

async function qslshackTest(body) {
  const account = qslshackAccount(body);
  const blocked = qslshackReady(account);
  if (blocked) return blocked;
  let result;
  try {
    result = await qslshackFetch(`/station_info/${encodeURIComponent(account.key)}`);
  } catch {
    return fail("Could not reach QSL Shack.");
  }
  if (result.status === 401 || result.status === 403) return fail(qslshackMessage(result, account.key, "QSL Shack did not accept that key."));
  if (result.status === 404) {
    let auth;
    try {
      auth = await qslshackFetch(`/check_auth/${encodeURIComponent(account.key)}`);
    } catch {
      return fail("Could not reach QSL Shack.");
    }
    const rights = String(auth.json?.rights ?? "").toLowerCase();
    const status = String(auth.json?.status ?? "").toLowerCase();
    if (auth.status === 401 || status === "failed") return fail("QSL Shack did not accept that key. Make a new key under Logbook Settings, then Logging Software.");
    if (auth.status < 200 || auth.status >= 300 || (status && status !== "valid")) return fail(qslshackMessage(auth, account.key, "QSL Shack did not accept that key."));
    if (rights === "r") return fail("That QSL Shack key can only read. Make a key that can send contacts.");
    return { ok: true, message: "QSL Shack accepted the key. The Station ID is sent with each contact." };
  }
  if (result.status < 200 || result.status >= 300) return fail(qslshackMessage(result, account.key, "QSL Shack did not accept that key."));
  const stations = qslshackStations(result.json);
  if (stations.length === 0) return fail("QSL Shack accepted the key, but it did not list a station. Use the Station ID shown beside the logbook.");
  const match = stations.find((row) => String(row?.station_id ?? row?.stationId ?? "") === account.stationId);
  if (!match) {
    const ids = stations.map((row) => String(row?.station_id ?? row?.stationId ?? "")).filter(Boolean);
    return fail(ids.length ? `That Station ID is not on this key. QSL Shack listed ${ids.join(", ")}.` : "That Station ID is not on this key.");
  }
  const name = str(match.station_profile_name || match.station_callsign);
  return { ok: true, message: name ? `QSL Shack accepted the key for ${name}.` : "QSL Shack accepted the key and Station ID." };
}

function qslshackKept(result) {
  const text = String(result.text || "").toLowerCase();
  const status = String(result.json?.status ?? "").toLowerCase();
  const messages = Array.isArray(result.json?.messages) ? result.json.messages.map(String).join(" ").toLowerCase() : String(result.json?.messages ?? "").toLowerCase();
  const combined = `${text} ${status} ${messages}`;
  const already = /already|duplicate/.test(combined);
  if (result.status === 401 || result.status === 403) return false;
  if (result.status !== 200 && result.status !== 201) return already;
  if (already) return true;
  if (status === "created" || status === "success" || /\bcreated\b/.test(text)) {
    const imported = result.json?.imported_count;
    if (typeof imported === "number" && imported < 1 && !already) return false;
    return true;
  }
  return false;
}

async function qslshackUpload(body) {
  const account = qslshackAccount(body);
  const blocked = qslshackReady(account);
  if (blocked) return blocked;
  const records = Array.isArray(body.records) ? body.records : [];
  if (records.length === 0) return fail("No QSOs to send.");
  const sentIds = [];
  const problems = [];
  for (const item of records.slice(0, 20)) {
    const id = str(item?.id);
    const adif = typeof item?.adif === "string" ? item.adif : "";
    if (!id || !adif.trim()) continue;
    let result;
    try {
      result = await qslshackFetch("/qso", {
        method: "POST",
        body: {
          key: account.key,
          station_profile_id: account.stationId,
          type: "adif",
          string: adif,
        },
      });
    } catch {
      return sentIds.length ? { ok: true, message: `QSL Shack accepted ${sentIds.length} QSOs. The rest could not be sent.`, sentIds } : fail("Could not reach QSL Shack.");
    }
    if (result.status === 401 || result.status === 403) {
      return sentIds.length
        ? { ok: true, message: `QSL Shack accepted ${sentIds.length} QSOs. ${qslshackMessage(result, account.key, "The rest were refused.")}`, sentIds }
        : fail(qslshackMessage(result, account.key, "QSL Shack did not accept that key."));
    }
    if (qslshackKept(result)) {
      sentIds.push(id);
      continue;
    }
    const reason = qslshackMessage(result, account.key, "QSL Shack did not keep that contact.");
    if (problems.length < 3 && reason) problems.push(reason);
  }
  if (sentIds.length === 0) return fail(problems[0] || "QSL Shack did not accept those QSOs.");
  const skipped = records.length - sentIds.length;
  return {
    ok: true,
    message: `QSL Shack accepted ${sentIds.length} QSOs${skipped ? `, ${skipped} were not accepted` : ""}${problems.length ? `. ${problems.join(" ")}` : ""}.`,
    sentIds,
  };
}

async function handleService(pathname, body) {
  const input = body && typeof body === "object" ? body : {};
  if (pathname === "/api/services/lotw/locations") return lotwLocations(input);
  if (pathname === "/api/services/lotw/download") return lotwDownload(input);
  if (pathname === "/api/services/lotw/upload") return lotwUpload(input);
  if (pathname === "/api/services/eqsl/upload") return eqslUpload(input);
  if (pathname === "/api/services/eqsl/inbox") return eqslInbox(input);
  if (pathname === "/api/services/clublog/test") return clublogTest(input);
  if (pathname === "/api/services/clublog/upload") return clublogUpload(input);
  if (pathname === "/api/services/qslshack/test") return qslshackTest(input);
  if (pathname === "/api/services/qslshack/upload") return qslshackUpload(input);
  if (pathname === "/api/services/qrz/lookup") return qrzLookup(input);
  if (pathname === "/api/services/qrz/test") return qrzTest(input);
  if (pathname === "/api/services/qrz/upload") return qrzUpload(input);
  return fail("Unknown request.");
}

module.exports = { handleService };

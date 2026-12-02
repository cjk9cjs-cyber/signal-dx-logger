const { execFile } = require("node:child_process");
const { readFileSync, writeFileSync } = require("node:fs");
const { access, mkdtemp, readFile, rm, writeFile } = require("node:fs/promises");
const { homedir, tmpdir } = require("node:os");
const { basename, delimiter, join } = require("node:path");

const USER_AGENT = "SignalDX/1.1.13 (desktop logger)";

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
    const args = ["-q", "-x", "-u", "-a", "compliant", "-d"];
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

let clublogHold = "";
let clublogHoldUntil = 0;
let clublogEdge = false;
let clublogHoldLoaded = false;

function clublogHoldPath() {
  try {
    const { app } = require("electron");
    return join(app.getPath("userData"), "clublog-hold.json");
  } catch {
    return "";
  }
}

function loadClublogHold() {
  const file = clublogHoldPath();
  if (!file) return;
  try {
    const saved = JSON.parse(readFileSync(file, "utf8"));
    if (saved?.edge === true && Number(saved.until) > Date.now()) {
      clublogEdge = true;
      clublogHoldUntil = Number(saved.until);
    }
  } catch {
    /* no hold saved */
  }
}

function saveClublogHold() {
  const file = clublogHoldPath();
  if (!file) return;
  try {
    writeFileSync(file, clublogEdge && clublogHoldUntil > Date.now() ? JSON.stringify({ edge: true, until: clublogHoldUntil }) : "{}");
  } catch {
    /* the request still stops */
  }
}

function ensureClublogHold() {
  if (clublogHoldLoaded) return;
  clublogHoldLoaded = true;
  loadClublogHold();
}

function edgeWaitMessage() {
  const when = new Date(clublogHoldUntil).toLocaleString(undefined, { hour: "numeric", minute: "2-digit", month: "short", day: "numeric" });
  return `Club Log's upload page is still refusing this computer, before it checks the email and password. The logger will not try again until ${when}. Another try starts the refusal over.`;
}

function clublogLogin(body) {
  const email = str(body.email);
  const password = str(body.password);
  const call = callsign(body.callsign);
  return { email, password, call };
}

function clublogKey(login) {
  return `${login.email.toLowerCase()}\n${login.password}\n${login.call}`;
}

function clublogReady(login) {
  ensureClublogHold();
  if (!login.email || !login.password) return fail("Enter the Club Log email and application password first.");
  if (!login.call) return fail("Enter the Club Log callsign.");
  if (clublogEdge && Date.now() < clublogHoldUntil) return fail(edgeWaitMessage());
  if (clublogEdge) {
    clublogEdge = false;
    clublogHold = "";
    clublogHoldUntil = 0;
    saveClublogHold();
  }
  if (clublogHold && clublogHold === clublogKey(login) && Date.now() < clublogHoldUntil) {
    return fail("Club Log refused the last try. Wait before trying again, so this computer is not blocked.");
  }
  if (Date.now() >= clublogHoldUntil) clublogHold = "";
  return null;
}

function clublogEdgeBlock(text) {
  return /nginx/i.test(text) && /forbidden/i.test(text);
}

function clublogRefuse(login, text) {
  clublogHold = clublogKey(login);
  if (clublogEdgeBlock(text)) {
    clublogEdge = true;
    clublogHoldUntil = Date.now() + 24 * 60 * 60 * 1000;
    saveClublogHold();
    return fail(edgeWaitMessage());
  }
  clublogEdge = false;
  clublogHoldUntil = Number.POSITIVE_INFINITY;
  return fail(text || "Club Log refused that email or password.");
}

function oneAdifRecord(adif) {
  const source = String(adif);
  const eoh = source.toUpperCase().indexOf("<EOH>");
  const body = eoh >= 0 ? source.slice(eoh + 5) : source;
  const eor = body.toUpperCase().indexOf("<EOR>");
  return (eor >= 0 ? body.slice(0, eor + 5) : body).trim();
}

function clublogAuthProblem(text) {
  return /password|e-?mail|login|denied|invalid|unauthor|api key|forbidden|callsign/i.test(text);
}

async function clublogRealtime(login, adif) {
  const blocked = clublogReady(login);
  if (blocked) return blocked;
  const form = new URLSearchParams();
  form.set("email", login.email);
  form.set("password", login.password);
  form.set("callsign", login.call);
  form.set("api", "1");
  if (adif) form.set("adif", adif);
  let response;
  try {
    response = await fetch("https://clublog.org/realtime.php", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return fail("Could not reach Club Log.");
  }
  const text = clip(await response.text(), [login.password, login.email]);
  if (response.status === 403) {
    if (!adif && /adif|record/i.test(text) && !/password|login|api key/i.test(text)) {
      clublogHold = "";
      clublogHoldUntil = 0;
      clublogEdge = false;
      saveClublogHold();
      return { ok: true, message: "Club Log accepted the email and password." };
    }
    return clublogRefuse(login, text);
  }
  if (response.status === 200) {
    clublogHold = "";
    clublogEdge = false;
    saveClublogHold();
    if (!adif) return { ok: true, message: "Club Log accepted the email and password." };
    return { ok: true, message: text || "Club Log accepted the contact." };
  }
  if (response.status === 400 && !adif && !clublogAuthProblem(text)) {
    clublogHold = "";
    clublogEdge = false;
    saveClublogHold();
    return { ok: true, message: "Club Log accepted the email and password." };
  }
  return fail(text || `Club Log returned ${response.status}.`);
}

async function clublogTest(body) {
  return clublogRealtime(clublogLogin(body), "");
}

async function clublogUpload(body) {
  const login = clublogLogin(body);
  const adif = typeof body.adif === "string" ? body.adif : "";
  const blocked = clublogReady(login);
  if (blocked) return blocked;
  if (!adif.trim()) return fail("There are no QSOs to upload.");
  if (tooBig(adif)) return fail("That upload is larger than 15 MB. Upload again to send the next batch.");
  const records = adif.toUpperCase().split("<EOR>").length - 1;
  if (records <= 1) return clublogRealtime(login, oneAdifRecord(adif));
  const form = new FormData();
  form.append("email", login.email);
  form.append("password", login.password);
  form.append("callsign", login.call);
  form.append("api", "1");
  form.append("file", new Blob([adif], { type: "text/plain" }), "signal-dx.adi");
  let response;
  try {
    response = await fetch("https://clublog.org/putlogs.php", {
      method: "POST",
      headers: { "User-Agent": USER_AGENT },
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    return fail("Could not reach Club Log.");
  }
  const text = clip(await response.text(), [login.password, login.email]);
  if (response.status === 403) return clublogRefuse(login, text);
  if (response.status === 200) {
    clublogHold = "";
    clublogEdge = false;
    saveClublogHold();
    return { ok: true, message: text || "Club Log accepted the upload." };
  }
  return fail(text || `Club Log returned ${response.status}.`);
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

async function handleService(pathname, body) {
  const input = body && typeof body === "object" ? body : {};
  if (pathname === "/api/services/lotw/locations") return lotwLocations(input);
  if (pathname === "/api/services/lotw/download") return lotwDownload(input);
  if (pathname === "/api/services/lotw/upload") return lotwUpload(input);
  if (pathname === "/api/services/eqsl/upload") return eqslUpload(input);
  if (pathname === "/api/services/eqsl/inbox") return eqslInbox(input);
  if (pathname === "/api/services/clublog/test") return clublogTest(input);
  if (pathname === "/api/services/clublog/upload") return clublogUpload(input);
  if (pathname === "/api/services/qrz/lookup") return qrzLookup(input);
  if (pathname === "/api/services/qrz/test") return qrzTest(input);
  if (pathname === "/api/services/qrz/upload") return qrzUpload(input);
  return fail("Unknown request.");
}

module.exports = { handleService };

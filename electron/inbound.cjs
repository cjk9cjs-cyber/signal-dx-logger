const { app, BrowserWindow } = require("electron");
const dgram = require("node:dgram");
const http = require("node:http");
const { execFile } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { readFileSync, writeFileSync } = require("node:fs");
const { networkInterfaces } = require("node:os");
const path = require("node:path");
const { publicStation } = require("./logs.cjs");
const { parsePacket } = require("./wsjtx.cjs");

const HOST = "127.0.0.1";

let socket = null;
let server = null;
let sender = null;
let state = {
  enabled: true,
  receiveEnabled: true,
  receivePort: 2333,
  sendEnabled: true,
  sendAddress: HOST,
  sendPort: 12060,
  udpPort: 2333,
  httpPort: 7701,
  udpListening: false,
  httpListening: false,
  error: "",
  program: "",
};
const waiters = new Map();

function configPath() {
  return path.join(app.getPath("userData"), "inbound.json");
}

function validPort(value) {
  return Number.isInteger(value) && value >= 1024 && value <= 65535;
}

function addressOf(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(text) || /^[A-Za-z0-9.-]+$/.test(text)) return text.slice(0, 80);
  return HOST;
}

function loadConfig() {
  try {
    const parsed = JSON.parse(readFileSync(configPath(), "utf8"));
    if (typeof parsed.receiveEnabled === "boolean") state.receiveEnabled = parsed.receiveEnabled;
    else if (typeof parsed.enabled === "boolean") state.receiveEnabled = parsed.enabled;
    if (typeof parsed.sendEnabled === "boolean") state.sendEnabled = parsed.sendEnabled;
    const legacy = Number(parsed.udpPort ?? parsed.port);
    const receivePort = Number(parsed.receivePort ?? (legacy === 2237 ? 2333 : legacy));
    const sendPort = Number(parsed.sendPort);
    const httpPort = Number(parsed.httpPort);
    if (validPort(receivePort)) state.receivePort = receivePort;
    if (validPort(sendPort)) state.sendPort = sendPort;
    if (validPort(httpPort)) state.httpPort = httpPort;
    if (typeof parsed.sendAddress === "string") state.sendAddress = addressOf(parsed.sendAddress);
  } catch {
    /* first run uses UDP send 12060 and UDP receive 2333 */
  }
  state.udpPort = state.receivePort;
  state.enabled = state.receiveEnabled || state.sendEnabled;
}

function saveConfig() {
  writeFileSync(configPath(), JSON.stringify({
    enabled: state.receiveEnabled,
    receiveEnabled: state.receiveEnabled,
    receivePort: state.receivePort,
    sendEnabled: state.sendEnabled,
    sendAddress: state.sendAddress,
    sendPort: state.sendPort,
    udpPort: state.receivePort,
    httpPort: state.httpPort,
  }, null, 2));
}

function snapshot() {
  return {
    ok: true,
    enabled: state.receiveEnabled,
    receiveEnabled: state.receiveEnabled,
    receivePort: state.receivePort,
    sendEnabled: state.sendEnabled,
    sendAddress: state.sendAddress,
    sendPort: state.sendPort,
    port: state.receivePort,
    udpPort: state.receivePort,
    httpPort: state.httpPort,
    host: HOST,
    listening: state.udpListening || state.httpListening,
    udpListening: state.udpListening,
    httpListening: state.httpListening,
    error: state.error,
    program: state.program,
  };
}

function broadcast(payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send("inbound", payload);
  }
}

function publish() {
  broadcast({ kind: "status", ...snapshot() });
}

function noteError(message) {
  state.error = state.error ? `${state.error} ${message}` : message;
}

function askRenderer(packet) {
  const requestId = randomBytes(8).toString("hex");
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiters.delete(requestId);
      resolve({ ok: false, message: "Open the logbook window, then send the contact again." });
    }, 5000);
    waiters.set(requestId, (result) => {
      clearTimeout(timer);
      resolve(result);
    });
    broadcast({ ...packet, requestId });
  });
}

function rememberProgram(name) {
  const program = String(name ?? "").replace(/[^\w .+/()-]/g, "").trim().slice(0, 40);
  if (!program || program === state.program) return;
  state.program = program;
  publish();
}

function tagText(xml, name) {
  const match = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i"));
  return match ? match[1].replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&").trim() : "";
}

function qsoFromContact(xml) {
  const call = tagText(xml, "call").toUpperCase();
  if (!call) return null;
  const stamp = tagText(xml, "timestamp");
  const date = /^\d{4}-\d{2}-\d{2}/.test(stamp) ? stamp.slice(0, 10) : "";
  const time = stamp.match(/(\d{2}):(\d{2})/);
  const rx = Number(tagText(xml, "rxfreq") || tagText(xml, "txfreq"));
  const band = tagText(xml, "band");
  return {
    call,
    grid: tagText(xml, "gridsquare").toUpperCase(),
    freqHz: Number.isFinite(rx) && rx > 0 ? rx * 10 : 0,
    mode: tagText(xml, "mode"),
    rstSent: tagText(xml, "snt"),
    rstRcvd: tagText(xml, "rcv"),
    txPower: tagText(xml, "power"),
    comment: tagText(xml, "comment"),
    name: tagText(xml, "name"),
    date,
    timeOn: time ? `${time[1]}:${time[2]}` : "",
    timeOff: time ? `${time[1]}:${time[2]}` : "",
    operator: tagText(xml, "operator"),
    myCall: tagText(xml, "mycall"),
    myGrid: "",
    band: /^\d+(\.\d+)?$/.test(band) ? `${band}m` : band,
    myRig: "",
    antenna: "",
  };
}

function onPacket(message, rinfo) {
  if (rinfo.address !== HOST && rinfo.address !== "::ffff:127.0.0.1") return;
  if (message.length >= 4 && message.readUInt32BE(0) === 0xadbccbda) {
    let packet;
    try {
      packet = parsePacket(message);
    } catch {
      return;
    }
    if (!packet) return;
    rememberProgram(packet.program);
    if (packet.kind === "heartbeat") return;
    broadcast(packet);
    return;
  }
  const text = message.toString("utf8");
  if (/<contactinfo[\s>]/i.test(text)) {
    const qso = qsoFromContact(text);
    if (!qso) return;
    rememberProgram("N1MM");
    broadcast({ kind: "qso", program: "N1MM", qso });
    return;
  }
  if (/<EOR>|<CALL[: >]/i.test(text)) {
    rememberProgram("UDP");
    broadcast({ kind: "adif", program: "UDP", adif: text });
  }
}

function stopSocket() {
  const current = socket;
  socket = null;
  if (!current) return;
  current.removeAllListeners();
  try {
    current.close();
  } catch {
    /* already closed */
  }
}

function stopServer() {
  const current = server;
  server = null;
  if (!current) return;
  current.close();
}

function listenUdp() {
  stopSocket();
  state.udpListening = false;
  const next = dgram.createSocket({ type: "udp4" });
  socket = next;
  next.on("error", (error) => {
    if (socket !== next) return;
    state.udpListening = false;
    noteError(error.code === "EADDRINUSE"
      ? `UDP receive port ${state.receivePort} is already used by another program.`
      : "Could not open the UDP port.");
    publish();
  });
  next.on("message", onPacket);
  next.bind(state.receivePort, HOST, () => {
    if (socket !== next) return;
    state.udpListening = true;
    publish();
  });
}

function localAddress(request) {
  const address = request.socket.remoteAddress;
  return address === HOST || address === "::1" || address === "::ffff:127.0.0.1";
}

function sendJson(response, status, body) {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  response.end(payload);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > 200_000) {
        reject(new Error("That contact is too large."));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", () => reject(new Error("The request stopped.")));
  });
}

function field(body, ...keys) {
  for (const key of keys) {
    const value = body[key];
    if (typeof value === "string" || typeof value === "number") return String(value).trim();
  }
  return "";
}

function clock(value) {
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 4) return `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
  return "";
}

function day(value) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 8) return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

function freqHz(body) {
  const explicit = Number(body.freqHz ?? body.frequencyHz);
  if (Number.isFinite(explicit) && explicit > 0) return explicit;
  const freq = Number(body.freq ?? body.frequency ?? body.FREQ);
  if (!Number.isFinite(freq) || freq <= 0) return 0;
  return freq >= 100_000 ? freq : freq * 1_000_000;
}

function qsoFromJson(body, program) {
  return {
    call: field(body, "call", "CALL").slice(0, 32),
    grid: field(body, "grid", "gridsquare", "GRIDSQUARE").slice(0, 12),
    freqHz: freqHz(body),
    mode: field(body, "mode", "MODE", "submode", "SUBMODE").slice(0, 16),
    rstSent: field(body, "rstSent", "rst_sent", "RST_SENT").slice(0, 8),
    rstRcvd: field(body, "rstRcvd", "rst_rcvd", "RST_RCVD").slice(0, 8),
    txPower: field(body, "txPower", "power", "TX_PWR").slice(0, 16),
    comment: field(body, "comment", "COMMENT").slice(0, 200),
    name: field(body, "name", "NAME").slice(0, 40),
    date: day(field(body, "date", "qsoDate", "QSO_DATE")),
    timeOn: clock(field(body, "timeOn", "time", "TIME_ON")),
    timeOff: clock(field(body, "timeOff", "TIME_OFF")),
    operator: field(body, "operator", "OPERATOR").slice(0, 32),
    myCall: field(body, "myCall", "stationCall", "STATION_CALLSIGN").slice(0, 32),
    myGrid: field(body, "myGrid", "MY_GRIDSQUARE").slice(0, 12),
    band: field(body, "band", "BAND").slice(0, 12),
    myRig: field(body, "radio", "myRig", "MY_RIG").slice(0, 80),
    antenna: field(body, "antenna", "ANTENNA").slice(0, 80),
    program,
  };
}

async function handleHttp(request, response) {
  if (!localAddress(request)) {
    sendJson(response, 403, { ok: false, message: "Only programs on this computer can connect." });
    return;
  }
  const url = new URL(request.url || "/", `http://${HOST}`);
  if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/status")) {
    sendJson(response, 200, {
      ok: true,
      name: "Signal DX Logger",
      station: "/station",
      qso: "/qso",
      adif: "/adif",
      udp: `${HOST}:${state.receivePort}`,
    });
    return;
  }
  if (request.method === "GET" && url.pathname === "/station") {
    sendJson(response, 200, { ok: true, station: publicStation() });
    return;
  }
  if (request.method !== "POST" || (url.pathname !== "/qso" && url.pathname !== "/adif")) {
    sendJson(response, 404, { ok: false, message: "Use GET /station, POST /qso, or POST /adif." });
    return;
  }
  const type = String(request.headers["content-type"] || "").toLowerCase();
  const json = type.includes("application/json");
  const adif = type.includes("application/adif") || type.includes("text/adif");
  if (url.pathname === "/qso" && !json) {
    sendJson(response, 415, { ok: false, message: "POST /qso as application/json." });
    return;
  }
  if (url.pathname === "/adif" && !adif && !json) {
    sendJson(response, 415, { ok: false, message: "POST /adif as application/adif." });
    return;
  }
  let text = "";
  try {
    text = await readBody(request);
  } catch (error) {
    sendJson(response, 400, { ok: false, message: error instanceof Error ? error.message : "That request could not be read." });
    return;
  }
  const program = field(
    json ? safeJson(text) : {},
    "program",
  ) || String(request.headers["user-agent"] || "HTTP").slice(0, 40);
  rememberProgram(program);
  const packet = url.pathname === "/adif" || (json && text.includes("<EOR"))
    ? { kind: "adif", program, adif: json ? field(safeJson(text), "adif") || text : text }
    : { kind: "qso", program, qso: qsoFromJson(safeJson(text), program) };
  const result = await askRenderer(packet);
  const unavailable = /window|closing/i.test(result.message || "");
  sendJson(response, result.ok ? 200 : unavailable ? 503 : 400, result);
}

function safeJson(text) {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function listenHttp() {
  stopServer();
  state.httpListening = false;
  const next = http.createServer((request, response) => {
    void handleHttp(request, response).catch(() => {
      if (!response.headersSent) sendJson(response, 500, { ok: false, message: "The logbook could not take that request." });
    });
  });
  server = next;
  next.on("error", (error) => {
    if (server !== next) return;
    state.httpListening = false;
    noteError(error.code === "EADDRINUSE"
      ? `HTTP port ${state.httpPort} is already used by another program.`
      : "Could not open the HTTP port.");
    publish();
  });
  next.listen(state.httpPort, HOST, () => {
    if (server !== next) return;
    state.httpListening = true;
    publish();
  });
}

function xmlEscape(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function contactInfo(qso) {
  const mhz = Number(qso?.freq);
  const tenths = Number.isFinite(mhz) && mhz > 0 ? Math.round(mhz * 100000) : 0;
  const band = String(qso?.band ?? "").replace(/m$/i, "");
  const time = String(qso?.timeOn ?? "00:00");
  const stamp = `${qso?.date ?? ""} ${time.length === 5 ? `${time}:00` : time}`.trim();
  const fields = [
    ["app", "SignalDX"],
    ["timestamp", stamp],
    ["mycall", qso?.operator ?? ""],
    ["band", band],
    ["rxfreq", String(tenths)],
    ["txfreq", String(tenths)],
    ["operator", qso?.operator ?? ""],
    ["mode", qso?.mode ?? ""],
    ["call", qso?.call ?? ""],
    ["snt", qso?.rstSent ?? ""],
    ["rcv", qso?.rstRcvd ?? ""],
    ["gridsquare", qso?.grid ?? ""],
    ["name", qso?.name ?? ""],
    ["comment", qso?.comment ?? ""],
    ["power", qso?.txPower ?? ""],
    ["IsOriginal", "True"],
  ];
  const body = fields.map(([name, value]) => `<${name}>${xmlEscape(value)}</${name}>`).join("");
  return Buffer.from(`<?xml version="1.0" encoding="utf-8"?><contactinfo>${body}</contactinfo>`, "utf8");
}

function senderSocket() {
  if (sender) return sender;
  sender = dgram.createSocket("udp4");
  sender.on("error", () => {});
  return sender;
}

function thisComputer(address) {
  const text = address.toLowerCase();
  if (text === "127.0.0.1" || text === "localhost" || text === "::1" || text === "0.0.0.0") return true;
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list || []) {
      if (item.address.toLowerCase() === text) return true;
    }
  }
  return false;
}

function udpPortOpen(port) {
  return new Promise((resolve) => {
    execFile("netstat", ["-an", "-p", "udp"], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
      if (error) {
        resolve(null);
        return;
      }
      const end = `:${port}`;
      resolve(stdout.split(/\r?\n/).some((line) => {
        const parts = line.trim().split(/\s+/);
        return parts[0] === "UDP" && (parts[1] || "").endsWith(end);
      }));
    });
  });
}

async function testSend(body) {
  const port = Number(body.sendPort);
  const address = addressOf(body.sendAddress || state.sendAddress);
  if (!validPort(port)) return { ok: false, message: "Use a send port from 1024 to 65535." };
  if (port === state.receivePort || port === state.httpPort) {
    return { ok: false, message: "That port belongs to this logbook. The other logbook needs its own UDP port." };
  }
  if (!thisComputer(address)) {
    return {
      ok: true,
      message: `UDP cannot confirm a logbook on ${address}. Set that computer to receive UDP on port ${port}.`,
    };
  }
  const open = await udpPortOpen(port);
  if (open === null) return { ok: false, message: "Could not check that UDP port." };
  if (!open) return { ok: false, message: `Nothing on this computer is listening on UDP port ${port}.` };
  return { ok: true, message: `A program on this computer is listening on UDP port ${port}.` };
}

function forwardQso(qso) {
  if (!state.sendEnabled || !qso || typeof qso !== "object") return { ok: true };
  try {
    senderSocket().send(contactInfo(qso), state.sendPort, state.sendAddress);
  } catch {
    return { ok: false, message: "Could not send the contact." };
  }
  return { ok: true };
}

function listen() {
  state.error = "";
  state.udpPort = state.receivePort;
  state.enabled = state.receiveEnabled || state.sendEnabled;
  if (!state.receiveEnabled) {
    stopSocket();
    stopServer();
    state.udpListening = false;
    state.httpListening = false;
    publish();
    return;
  }
  if (state.receivePort === state.httpPort || (state.sendEnabled && state.receivePort === state.sendPort)) {
    stopSocket();
    stopServer();
    state.udpListening = false;
    state.httpListening = false;
    state.error = "UDP send, UDP receive, and HTTP each need their own port.";
    publish();
    return;
  }
  listenUdp();
  listenHttp();
}

function startInbound() {
  loadConfig();
  listen();
}

function handleInbound(action, payload) {
  if (action === "result") {
    const body = payload && typeof payload === "object" ? payload : {};
    const finish = waiters.get(body.requestId);
    if (finish) {
      waiters.delete(body.requestId);
      finish({
        ok: body.ok !== false,
        message: typeof body.message === "string" ? body.message.slice(0, 200) : "",
        added: Boolean(body.added),
      });
    }
    return { ok: true };
  }
  if (action === "forward") {
    const body = payload && typeof payload === "object" ? payload : {};
    return forwardQso(body.qso);
  }
  if (action === "get") return snapshot();
  if (action === "test") {
    const body = payload && typeof payload === "object" ? payload : {};
    return testSend(body);
  }
  if (action !== "set") return { ok: false, message: "Unknown connection request." };
  const body = payload && typeof payload === "object" ? payload : {};
  const receivePort = Number(body.receivePort ?? body.udpPort ?? body.port);
  const sendPort = Number(body.sendPort ?? state.sendPort);
  const httpPort = Number(body.httpPort ?? state.httpPort);
  if (!validPort(receivePort) || !validPort(sendPort) || !validPort(httpPort)) {
    return { ok: false, message: "Use ports from 1024 to 65535." };
  }
  state.receiveEnabled = body.receiveEnabled !== false && body.enabled !== false;
  state.sendEnabled = body.sendEnabled !== false;
  state.receivePort = receivePort;
  state.udpPort = receivePort;
  state.sendPort = sendPort;
  state.sendAddress = addressOf(body.sendAddress || state.sendAddress);
  state.httpPort = httpPort;
  state.enabled = state.receiveEnabled || state.sendEnabled;
  state.program = "";
  saveConfig();
  listen();
  return snapshot();
}

function closeInbound() {
  stopSocket();
  stopServer();
  if (sender) {
    sender.close();
    sender = null;
  }
  for (const finish of waiters.values()) finish({ ok: false, message: "The logbook is closing." });
  waiters.clear();
}

module.exports = { startInbound, handleInbound, closeInbound };

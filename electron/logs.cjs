const { app, BrowserWindow, dialog } = require("electron");
const { createHash, randomBytes } = require("node:crypto");
const { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const ID = /^[a-f0-9]{32}$/;

const KEEP_BACKUPS = 14;
let current = null;
let backupTimer = null;
let backupError = "";

function logsDir() {
  const dir = path.join(app.getPath("userData"), "logs");
  mkdirSync(dir, { recursive: true });
  return dir;
}

function catalogFile() {
  return path.join(logsDir(), "catalog.json");
}

function fileFor(id) {
  if (!ID.test(id)) throw new Error("That log is not on this computer.");
  return path.join(logsDir(), `${id}.sqlite`);
}

function readCatalog() {
  const file = catalogFile();
  if (!existsSync(file)) return { activeId: "", logs: [] };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error("The log list could not be read.");
  }
  const logs = Array.isArray(parsed.logs) ? parsed.logs : [];
  return {
    activeId: typeof parsed.activeId === "string" ? parsed.activeId : "",
    logs: logs.filter((log) => log && ID.test(log.id) && typeof log.name === "string").map((log) => ({
      id: log.id,
      name: log.name.slice(0, 40),
    })),
  };
}

function writeCatalog(catalog) {
  const file = catalogFile();
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(catalog, null, 2));
  renameSync(tmp, file);
}

function cleanName(value) {
  const name = String(value ?? "").replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!name) throw new Error("Name the log first.");
  return name;
}

function openFile(id) {
  const db = new DatabaseSync(fileFor(id));
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS qsos (
      id TEXT PRIMARY KEY,
      call TEXT NOT NULL,
      qso_date TEXT NOT NULL,
      time_on TEXT NOT NULL,
      data TEXT NOT NULL
    );
  `);
  return db;
}

function closeCurrent() {
  flushAutoBackups();
  if (!current) return;
  try {
    current.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  } catch {
    /* the file is still closed */
  }
  current.db.close();
  current = null;
}

function activate(id) {
  const catalog = readCatalog();
  const entry = catalog.logs.find((log) => log.id === id);
  if (!entry) throw new Error("That log is not on this computer.");
  if (!current || current.id !== id) {
    closeCurrent();
    current = { id, db: openFile(id) };
  }
  if (catalog.activeId !== id) {
    catalog.activeId = id;
    writeCatalog(catalog);
  }
  return { catalog, entry, db: current.db };
}

function readSettings(db) {
  const row = db.prepare("SELECT value FROM meta WHERE key = ?").get("settings");
  if (!row) return null;
  try {
    return JSON.parse(row.value);
  } catch {
    return null;
  }
}

function settingsFile() {
  return path.join(logsDir(), "settings.json");
}

function readSharedSettings() {
  const file = settingsFile();
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeSharedSettings(settings) {
  const file = settingsFile();
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(settings));
  renameSync(tmp, file);
}

function settingsFor(db) {
  const shared = readSharedSettings();
  if (shared) return shared;
  const stored = readSettings(db);
  if (stored) writeSharedSettings(stored);
  return stored;
}

function readQsos(db) {
  const rows = db.prepare("SELECT data FROM qsos").all();
  const qsos = [];
  for (const row of rows) {
    try {
      qsos.push(JSON.parse(row.data));
    } catch {
      /* skip a damaged row */
    }
  }
  return qsos;
}

function snapshot(id) {
  const { catalog, entry, db } = activate(id);
  const legacy = db.prepare("SELECT value FROM meta WHERE key = ?").get("legacy");
  return {
    ok: true,
    folder: logsDir(),
    active: entry,
    logs: catalog.logs,
    settings: settingsFor(db),
    qsos: readQsos(db),
    legacy: !legacy,
  };
}

function ensureDefault() {
  const catalog = readCatalog();
  let opened;
  if (catalog.logs.length > 0) {
    const active = catalog.logs.find((log) => log.id === catalog.activeId) ?? catalog.logs[0];
    opened = snapshot(active.id);
  } else {
    const id = randomBytes(16).toString("hex");
    const catalogNext = { activeId: id, logs: [{ id, name: "Station log" }] };
    writeCatalog(catalogNext);
    opened = snapshot(id);
  }
  try {
    runAutoBackup();
  } catch (error) {
    backupError = error instanceof Error ? error.message : "Automatic backup failed.";
  }
  return opened;
}

function qsoRecord(value) {
  if (!value || typeof value !== "object") throw new Error("That QSO could not be saved.");
  const qso = value;
  if (typeof qso.id !== "string" || qso.id.length < 1 || qso.id.length > 80) throw new Error("That QSO could not be saved.");
  const data = JSON.stringify(qso);
  if (data.length > 100_000) throw new Error("That QSO is too large to save.");
  return {
    id: qso.id,
    call: String(qso.call ?? "").slice(0, 32),
    qsoDate: String(qso.date ?? "").slice(0, 10),
    timeOn: String(qso.timeOn ?? "").slice(0, 8),
    data,
  };
}

function requireDb() {
  if (!current) ensureDefault();
  if (!current) throw new Error("Could not open a log.");
  return current.db;
}

function saveQsoRow(db, record) {
  db.prepare(
    `INSERT INTO qsos (id, call, qso_date, time_on, data) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET call = excluded.call, qso_date = excluded.qso_date, time_on = excluded.time_on, data = excluded.data`,
  ).run(record.id, record.call, record.qsoDate, record.timeOn, record.data);
}

function fileStats(db, id) {
  const file = fileFor(id);
  const count = db.prepare("SELECT COUNT(*) AS n FROM qsos").get();
  return { file, bytes: existsSync(file) ? statSync(file).size : 0, count: Number(count?.n ?? 0) };
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function windowForDialog() {
  return BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
}

function defaultBackupDir() {
  return path.join(app.getPath("userData"), "backups");
}

function backupConfigPath() {
  return path.join(app.getPath("userData"), "backups.json");
}

function backupSettings() {
  try {
    const parsed = JSON.parse(readFileSync(backupConfigPath(), "utf8"));
    return {
      enabled: parsed.enabled !== false,
      folder: typeof parsed.folder === "string" ? parsed.folder : "",
    };
  } catch {
    return { enabled: true, folder: "" };
  }
}

function saveBackupSettings(enabled, folder) {
  const current = backupSettings();
  const next = {
    enabled: typeof enabled === "boolean" ? enabled : current.enabled,
    folder: typeof folder === "string" ? folder : current.folder,
  };
  const file = backupConfigPath();
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(next, null, 2));
  renameSync(tmp, file);
}

function assertBackupFolder(folder) {
  const target = path.resolve(String(folder ?? ""));
  if (!path.isAbsolute(target)) throw new Error("Choose a folder on this computer.");
  const logs = path.resolve(logsDir()).toLowerCase();
  const lower = target.toLowerCase();
  if (lower === logs || lower.startsWith(`${logs}${path.sep}`)) {
    throw new Error("Choose a folder that is not the log database folder.");
  }
  mkdirSync(target, { recursive: true });
  return target;
}

function backupsRoot() {
  const chosen = backupSettings().folder;
  if (chosen) {
    try {
      return assertBackupFolder(chosen);
    } catch (error) {
      backupError = error instanceof Error ? error.message : "That backup folder could not be used.";
    }
  }
  const dir = defaultBackupDir();
  mkdirSync(dir, { recursive: true });
  return dir;
}

function backupDir(id) {
  const dir = path.join(backupsRoot(), id);
  mkdirSync(dir, { recursive: true });
  return dir;
}

function readLatest(id) {
  try {
    const parsed = JSON.parse(readFileSync(path.join(backupsRoot(), id, "latest.json"), "utf8"));
    if (typeof parsed.hash !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLatest(id, latest) {
  const file = path.join(backupDir(id), "latest.json");
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(latest));
  renameSync(tmp, file);
}

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function safeLogName(id) {
  const entry = readCatalog().logs.find((log) => log.id === id);
  return (entry?.name || "log").replace(/[<>:"/\\|?*]/g, "").trim() || "log";
}

function pruneBackups(id) {
  const dir = backupDir(id);
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".sqlite"))
    .map((name) => ({ name, mtime: statSync(path.join(dir, name)).mtimeMs }))
    .sort((a, b) => a.mtime - b.mtime);
  for (const file of files.slice(0, Math.max(0, files.length - KEEP_BACKUPS))) {
    rmSync(path.join(dir, file.name), { force: true });
  }
}

function backupOne(id) {
  const source = fileFor(id);
  if (!existsSync(source)) return false;
  if (current?.id === id) current.db.exec("PRAGMA wal_checkpoint(FULL)");
  const bytes = readFileSync(source);
  const hash = createHash("sha256").update(bytes).digest("hex");
  const previous = readLatest(id);
  if (previous && previous.hash === hash) return false;
  copyFileSync(source, path.join(backupDir(id), `${safeLogName(id)} ${stamp()}.sqlite`));
  writeLatest(id, { size: bytes.length, hash });
  pruneBackups(id);
  return true;
}

function runAutoBackup() {
  if (!backupSettings().enabled) return 0;
  const catalog = readCatalog();
  let copied = 0;
  for (const log of catalog.logs) {
    try {
      if (backupOne(log.id)) copied += 1;
    } catch (error) {
      backupError = error instanceof Error ? error.message : "Automatic backup failed.";
    }
  }
  if (copied > 0) backupError = "";
  return copied;
}

function scheduleAutoBackup() {
  if (!backupSettings().enabled || backupTimer) return;
  backupTimer = setTimeout(() => {
    backupTimer = null;
    runAutoBackup();
  }, 20000);
}

function flushAutoBackups() {
  if (backupTimer) {
    clearTimeout(backupTimer);
    backupTimer = null;
  }
  runAutoBackup();
}

function listBackups() {
  const catalog = readCatalog();
  const names = new Map(catalog.logs.map((log) => [log.id, log.name]));
  const root = backupsRoot();
  const recent = [];
  for (const id of readdirSync(root)) {
    if (!ID.test(id)) continue;
    const dir = path.join(root, id);
    let namesInDir = [];
    try {
      namesInDir = readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of namesInDir) {
      if (!name.endsWith(".sqlite")) continue;
      const file = path.join(dir, name);
      const info = statSync(file);
      recent.push({
        file,
        id,
        name: names.get(id) || "Database",
        when: info.mtime.toISOString(),
        bytes: info.size,
      });
    }
  }
  recent.sort((a, b) => b.when.localeCompare(a.when));
  return recent.slice(0, 20);
}

function backupStatus() {
  const settings = backupSettings();
  const recent = listBackups();
  return {
    ok: true,
    enabled: settings.enabled,
    backupFolder: backupsRoot(),
    custom: Boolean(settings.folder),
    keep: KEEP_BACKUPS,
    error: backupError,
    recent,
  };
}

async function chooseBackupFolder() {
  const picked = await dialog.showOpenDialog(windowForDialog(), {
    title: "Automatic backup folder",
    defaultPath: backupsRoot(),
    properties: ["openDirectory", "createDirectory"],
  });
  if (picked.canceled || !picked.filePaths[0]) return { ...backupStatus(), message: "" };
  const settings = backupSettings();
  const folder = assertBackupFolder(picked.filePaths[0]);
  saveBackupSettings(settings.enabled, folder);
  backupError = "";
  runAutoBackup();
  return { ...backupStatus(), message: `Automatic backups go to ${folder}.` };
}

function assertInsideBackups(filePath) {
  const root = path.resolve(backupsRoot()).toLowerCase();
  const target = path.resolve(String(filePath ?? "")).toLowerCase();
  if (target !== root && !target.startsWith(`${root}${path.sep}`)) throw new Error("That backup is not on this computer.");
  return path.resolve(String(filePath));
}

async function backupLog() {
  const db = requireDb();
  const catalog = readCatalog();
  const entry = catalog.logs.find((log) => log.id === current.id);
  const safeName = (entry?.name || "log").replace(/[<>:"/\\|?*]/g, "").trim() || "log";
  const picked = await dialog.showSaveDialog(windowForDialog(), {
    title: "Back up log",
    defaultPath: path.join(app.getPath("documents"), `${safeName} ${stamp().slice(0, 10)}.sqlite`),
    filters: [{ name: "Signal DX log", extensions: ["sqlite"] }],
  });
  if (picked.canceled || !picked.filePath) return { ok: true, message: "Backup cancelled." };
  db.exec("PRAGMA wal_checkpoint(FULL)");
  copyFileSync(fileFor(current.id), picked.filePath);
  const stats = fileStats(db, current.id);
  return { ok: true, message: `Backed up ${stats.count.toLocaleString()} QSOs to ${picked.filePath}.`, ...stats };
}

function assertLogFile(filePath) {
  if (!existsSync(filePath)) throw new Error("That file is not on this computer.");
  let db;
  try {
    db = new DatabaseSync(filePath, { readOnly: true });
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'qsos'").get();
    if (!table) throw new Error("That file is not a Signal DX log.");
    const check = db.prepare("PRAGMA integrity_check").all();
    const problems = check.map((row) => row.integrity_check).filter((value) => value && value !== "ok");
    if (problems.length > 0) throw new Error("That log file failed its integrity check.");
  } finally {
    db?.close();
  }
}

function installRestored(source, name) {
  assertLogFile(source);
  const id = randomBytes(16).toString("hex");
  copyFileSync(source, fileFor(id));
  const catalog = readCatalog();
  catalog.logs.push({ id, name: cleanName(name) });
  catalog.activeId = id;
  writeCatalog(catalog);
  const opened = snapshot(id);
  return { ...opened, message: `Restored ${opened.active.name}. It is open now.` };
}

async function restoreLog() {
  const picked = await dialog.showOpenDialog(windowForDialog(), {
    title: "Restore a log",
    properties: ["openFile"],
    filters: [{ name: "Signal DX log", extensions: ["sqlite"] }],
  });
  if (picked.canceled || !picked.filePaths[0]) return { ok: true, message: "Restore cancelled." };
  const source = picked.filePaths[0];
  const base = path.basename(source, path.extname(source)).replace(/[<>:"/\\|?*]/g, " ").trim();
  return installRestored(source, base || "Restored log");
}

function dupeKey(qso) {
  const call = String(qso.call ?? "").trim().toUpperCase();
  const date = String(qso.date ?? "");
  const time = String(qso.timeOn ?? "").slice(0, 5);
  if (!call || !date || time.length < 5) return "";
  return `${call}|${date}|${time}`;
}

function confirmationRank(qso) {
  const flags = ["qslRcvd", "lotwRcvd", "eqslRcvd", "qslSent", "lotwSent", "eqslSent", "clublogSent", "qslshackSent", "qrzSent"];
  return flags.reduce((count, flag) => count + (qso[flag] === "Y" ? 1 : 0), 0);
}

function removeDuplicates() {
  const db = requireDb();
  const rows = readQsos(db);
  const groups = new Map();
  for (const qso of rows) {
    const key = dupeKey(qso);
    if (!key || typeof qso.id !== "string") continue;
    const group = groups.get(key) ?? [];
    group.push(qso);
    groups.set(key, group);
  }
  const drop = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => confirmationRank(b) - confirmationRank(a) || Number(a.createdAt ?? 0) - Number(b.createdAt ?? 0));
    for (const extra of group.slice(1)) drop.push(extra.id);
  }
  if (drop.length === 0) {
    const stats = fileStats(db, current.id);
    return { ok: true, message: "No duplicate QSOs.", ...stats };
  }
  const remove = db.prepare("DELETE FROM qsos WHERE id = ?");
  db.exec("BEGIN");
  try {
    for (const id of drop) remove.run(id);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  const opened = snapshot(current.id);
  return { ...opened, message: `Removed ${drop.length.toLocaleString()} duplicate QSOs. The copy with the most confirmations was kept.` };
}

function handleLogs(action, payload) {
  const body = payload && typeof payload === "object" ? payload : {};
  if (action === "openActive") return ensureDefault();
  if (action === "create") {
    const id = randomBytes(16).toString("hex");
    const catalog = readCatalog();
    catalog.logs.push({ id, name: cleanName(body.name) });
    if (!catalog.activeId) catalog.activeId = id;
    writeCatalog(catalog);
    const fresh = openFile(id);
    fresh.close();
    return snapshot(current?.id || catalog.activeId);
  }
  if (action === "open") return snapshot(String(body.id ?? ""));
  if (action === "rename") {
    const { catalog, entry } = activate(String(body.id ?? ""));
    entry.name = cleanName(body.name);
    const stored = catalog.logs.find((log) => log.id === entry.id);
    if (stored) stored.name = entry.name;
    writeCatalog(catalog);
    return snapshot(entry.id);
  }
  if (action === "remove") {
    const catalog = readCatalog();
    const id = String(body.id ?? "");
    if (!catalog.logs.some((log) => log.id === id)) throw new Error("That log is not on this computer.");
    if (catalog.logs.length < 2) throw new Error("Keep at least one log.");
    if (current?.id === id) closeCurrent();
    rmSync(fileFor(id), { force: true });
    rmSync(`${fileFor(id)}-wal`, { force: true });
    rmSync(`${fileFor(id)}-shm`, { force: true });
    catalog.logs = catalog.logs.filter((log) => log.id !== id);
    if (catalog.activeId === id) catalog.activeId = catalog.logs[0].id;
    writeCatalog(catalog);
    return snapshot(catalog.activeId);
  }
  if (action === "saveSettings") {
    const db = requireDb();
    const data = JSON.stringify(body.settings ?? {});
    if (data.length > 200_000) throw new Error("Those settings are too large to save.");
    writeSharedSettings(body.settings ?? {});
    db.prepare(
      `INSERT INTO meta (key, value) VALUES ('settings', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(data);
    scheduleAutoBackup();
    return { ok: true };
  }
  if (action === "saveQso") {
    saveQsoRow(requireDb(), qsoRecord(body.qso));
    scheduleAutoBackup();
    return { ok: true };
  }
  if (action === "saveQsos") {
    const qsos = Array.isArray(body.qsos) ? body.qsos : [];
    const db = requireDb();
    db.exec("BEGIN");
    try {
      for (const qso of qsos) saveQsoRow(db, qsoRecord(qso));
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    scheduleAutoBackup();
    return { ok: true };
  }
  if (action === "deleteQso" || action === "deleteQsos") {
    const ids = action === "deleteQso"
      ? [String(body.id ?? "")]
      : (Array.isArray(body.ids) ? body.ids : []).map((id) => String(id));
    const unique = [...new Set(ids.filter((id) => id.length > 0 && id.length <= 80))].slice(0, 5000);
    if (unique.length === 0) throw new Error("Select a QSO to delete.");
    const db = requireDb();
    const remove = db.prepare("DELETE FROM qsos WHERE id = ?");
    db.exec("BEGIN");
    try {
      for (const id of unique) remove.run(id);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    scheduleAutoBackup();
    return { ok: true };
  }
  if (action === "clearQsos") {
    requireDb().exec("DELETE FROM qsos");
    scheduleAutoBackup();
    return { ok: true };
  }
  if (action === "info") {
    const db = requireDb();
    return { ok: true, ...fileStats(db, current.id) };
  }
  if (action === "check") {
    const db = requireDb();
    const rows = db.prepare("PRAGMA integrity_check").all();
    const problems = rows.map((row) => row.integrity_check).filter((value) => value && value !== "ok");
    const stats = fileStats(db, current.id);
    if (problems.length > 0) return { ok: false, message: problems.slice(0, 3).join(" "), ...stats };
    return { ok: true, message: `Database is ok. ${stats.count.toLocaleString()} QSOs, ${formatBytes(stats.bytes)}.`, ...stats };
  }
  if (action === "compact") {
    const db = requireDb();
    db.exec("VACUUM");
    const stats = fileStats(db, current.id);
    scheduleAutoBackup();
    return { ok: true, message: `Compacted the database to ${formatBytes(stats.bytes)}.`, ...stats };
  }
  if (action === "backup") return backupLog();
  if (action === "restore") return restoreLog();
  if (action === "backupStatus") {
    runAutoBackup();
    return backupStatus();
  }
  if (action === "backupSet") {
    saveBackupSettings(body.enabled !== false);
    if (body.enabled !== false) runAutoBackup();
    return backupStatus();
  }
  if (action === "backupFolder") {
    if (body.clear) {
      saveBackupSettings(undefined, "");
      backupError = "";
      runAutoBackup();
      return backupStatus();
    }
    return chooseBackupFolder();
  }
  if (action === "restoreAuto") {
    const source = assertInsideBackups(body.file);
    const id = path.basename(path.dirname(source));
    const catalog = readCatalog();
    const known = catalog.logs.find((log) => log.id === id);
    const day = path.basename(source, ".sqlite").slice(0, 10);
    const name = `${known?.name || "Database"} ${day}`.slice(0, 40);
    return installRestored(source, name);
  }
  if (action === "dedupe") {
    const result = removeDuplicates();
    scheduleAutoBackup();
    return result;
  }
  if (action === "markLegacy") {
    requireDb().prepare(
      `INSERT INTO meta (key, value) VALUES ('legacy', '1')
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run();
    return { ok: true };
  }
  throw new Error("Unknown log request.");
}

function textField(settings, key) {
  const value = settings && typeof settings[key] === "string" ? settings[key] : "";
  return value.slice(0, 80);
}

function publicStation() {
  const settings = readSharedSettings() || (current ? readSettings(current.db) : null);
  return {
    call: textField(settings, "myCall"),
    grid: textField(settings, "myGrid"),
    name: textField(settings, "myName"),
    state: textField(settings, "myState"),
    country: textField(settings, "myCountry"),
    power: textField(settings, "txPower"),
    radio: textField(settings, "myRig"),
    antenna: textField(settings, "myAntenna"),
  };
}

module.exports = { handleLogs, closeCurrent, flushAutoBackups, publicStation };

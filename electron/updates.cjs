const { app, BrowserWindow, dialog, shell } = require("electron");
const { createHash } = require("node:crypto");
const { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } = require("node:fs");
const { request } = require("node:https");
const { tmpdir } = require("node:os");
const path = require("node:path");

const API_URL = "https://api.github.com/repos/cjk9cjs-cyber/signal-dx-logger/releases/latest";
const RELEASES_URL = "https://github.com/cjk9cjs-cyber/signal-dx-logger/releases";
const README_URL = "https://github.com/cjk9cjs-cyber/signal-dx-logger/blob/master/README.md";
const WEBSITE_URL = "https://schmitforge.com";
const MAX_INSTALLER_BYTES = 250 * 1024 * 1024;

let state = {
  checkOnStartup: true,
  checking: false,
  downloading: false,
  progress: 0,
  updateAvailable: false,
  status: "",
  notes: "",
  version: "",
  htmlUrl: "",
  currentVersion: "",
};
let release = null;
let downloadRequest = null;

function configPath() {
  return path.join(app.getPath("userData"), "updates.json");
}

function loadConfig() {
  try {
    const parsed = JSON.parse(readFileSync(configPath(), "utf8"));
    if (typeof parsed.checkOnStartup === "boolean") state.checkOnStartup = parsed.checkOnStartup;
  } catch {
    /* first run checks on startup */
  }
}

function saveConfig() {
  writeFileSync(configPath(), JSON.stringify({ checkOnStartup: state.checkOnStartup }, null, 2));
}

function snapshot() {
  return {
    ok: true,
    checkOnStartup: state.checkOnStartup,
    checking: state.checking,
    downloading: state.downloading,
    progress: state.progress,
    updateAvailable: state.updateAvailable,
    status: state.status,
    notes: state.notes,
    version: state.version,
    htmlUrl: state.htmlUrl,
    currentVersion: state.currentVersion || app.getVersion(),
    releasesUrl: RELEASES_URL,
  };
}

function publish() {
  const payload = { kind: "update", ...snapshot() };
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send("inbound", payload);
  }
}

function parseVersion(raw) {
  const text = String(raw ?? "").trim().replace(/^[vV]/, "").split(/[-+]/)[0];
  const parts = text.split(".").map((part) => Number(part));
  if (parts.length < 1 || parts.some((part) => !Number.isInteger(part) || part < 0)) return null;
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function versionText(parts) {
  return parts ? `${parts[0]}.${parts[1]}.${parts[2]}` : "";
}

function compareVersion(left, right) {
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] - right[i];
  }
  return 0;
}

function allowedDownload(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "github.com") return parsed.pathname.startsWith("/cjk9cjs-cyber/signal-dx-logger/");
    return host === "objects.githubusercontent.com" || host === "release-assets.githubusercontent.com";
  } catch {
    return false;
  }
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": `SignalDXLogbook/${app.getVersion()}`,
      },
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        if (response.statusCode && response.statusCode >= 400) {
          reject(new Error(`Update check failed (HTTP ${response.statusCode}).`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new Error("Invalid release metadata."));
        }
      });
    });
    req.setTimeout(12000, () => req.destroy(new Error("Update check timed out.")));
    req.on("error", reject);
    req.end();
  });
}

function pickInstaller(assets) {
  let chosen = null;
  for (const asset of Array.isArray(assets) ? assets : []) {
    const name = String(asset?.name ?? "");
    if (!name.toLowerCase().endsWith(".exe")) continue;
    const preferred = /setup/i.test(name);
    if (chosen && !preferred) continue;
    const url = String(asset?.browser_download_url ?? "");
    if (!allowedDownload(url)) continue;
    const digest = String(asset?.digest ?? "");
    const sha = digest.toLowerCase().startsWith("sha256:") ? digest.slice(7).trim() : "";
    chosen = {
      url,
      name: path.basename(name).replace(/[<>:"/\\|?*]/g, "_"),
      size: Number(asset?.size) || 0,
      sha256: /^[a-f0-9]{64}$/i.test(sha) ? sha : "",
    };
    if (preferred) break;
  }
  return chosen;
}

function readRelease(json) {
  if (json?.draft === true) return { newer: false, message: `You are up to date (${versionText(parseVersion(app.getVersion()))}).` };
  const latest = parseVersion(json?.tag_name);
  const current = parseVersion(app.getVersion()) ?? [0, 0, 0];
  if (!latest) throw new Error(`Could not read version from latest release tag '${json?.tag_name ?? ""}'.`);
  const newer = compareVersion(latest, current) > 0;
  const installer = pickInstaller(json?.assets);
  return {
    newer,
    message: newer
      ? `Update ${versionText(latest)} available (current ${versionText(current)}).`
      : `You are up to date (${versionText(current)}).`,
    info: {
      version: versionText(latest),
      notes: String(json?.body ?? "").slice(0, 4000),
      htmlUrl: String(json?.html_url ?? "").startsWith("https://github.com/cjk9cjs-cyber/signal-dx-logger/")
        ? String(json.html_url)
        : RELEASES_URL,
      installer,
    },
  };
}

async function checkForUpdates(userInitiated) {
  if (state.checking || state.downloading) return snapshot();
  state.checking = true;
  state.currentVersion = app.getVersion();
  if (userInitiated) state.status = "Checking GitHub Releases…";
  publish();
  try {
    const json = await getJson(API_URL);
    const result = readRelease(json);
    state.status = result.message;
    state.updateAvailable = Boolean(result.newer);
    state.notes = result.newer ? result.info.notes : "";
    state.version = result.newer ? result.info.version : "";
    state.htmlUrl = result.newer ? result.info.htmlUrl : "";
    release = result.newer ? result.info : null;
  } catch (error) {
    if (userInitiated) state.status = error instanceof Error ? error.message : "Update check failed.";
    state.updateAvailable = false;
    release = null;
  } finally {
    state.checking = false;
    publish();
  }
  return snapshot();
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = require("node:fs").createReadStream(file);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

function downloadFile(url, destination, onProgress) {
  return new Promise((resolve, reject) => {
    const req = request(url, {
      headers: { "User-Agent": `SignalDXLogbook/${app.getVersion()}` },
    }, (response) => {
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        response.resume();
        if (!allowedDownload(response.headers.location)) {
          reject(new Error("The installer download was redirected off GitHub."));
          return;
        }
        downloadFile(response.headers.location, destination, onProgress).then(resolve, reject);
        return;
      }
      if (!response.statusCode || response.statusCode >= 400) {
        response.resume();
        reject(new Error(`Download failed (HTTP ${response.statusCode ?? 0}).`));
        return;
      }
      const total = Number(response.headers["content-length"]) || release?.installer?.size || 0;
      if (total > MAX_INSTALLER_BYTES) {
        response.resume();
        reject(new Error("That installer is too large."));
        return;
      }
      let received = 0;
      const file = createWriteStream(destination);
      response.on("data", (chunk) => {
        received += chunk.length;
        if (received > MAX_INSTALLER_BYTES) {
          req.destroy(new Error("That installer is too large."));
          return;
        }
        if (total > 0) onProgress(Math.min(100, Math.round((received / total) * 100)));
      });
      response.pipe(file);
      file.on("finish", () => file.close(() => resolve()));
      file.on("error", reject);
    });
    downloadRequest = req;
    req.setTimeout(10 * 60 * 1000, () => req.destroy(new Error("Download timed out.")));
    req.on("error", reject);
    req.end();
  });
}

async function installUpdate() {
  if (!release?.installer?.url || state.downloading) {
    if (release?.htmlUrl) await shell.openExternal(release.htmlUrl);
    return { ...snapshot(), message: "Opened the release page." };
  }
  const choice = await dialog.showMessageBox({
    type: "info",
    buttons: ["Download and install", "Cancel"],
    defaultId: 0,
    cancelId: 1,
    title: `Update to Signal DX Logbook ${release.version}`,
    message: `Download and install Signal DX Logbook ${release.version}?`,
    detail: `Current version: ${app.getVersion()}\nThe installer will start and this logbook will close. Your logs stay on this computer.`,
  });
  if (choice.response !== 0) return snapshot();
  const folder = path.join(tmpdir(), "signal-dx-logger", "updates");
  mkdirSync(folder, { recursive: true });
  const finalPath = path.join(folder, release.installer.name || "SignalDX-Logbook-Setup.exe");
  const partPath = `${finalPath}.part`;
  state.downloading = true;
  state.progress = 0;
  state.status = `Downloading Signal DX Logbook ${release.version}…`;
  publish();
  try {
    if (!(existsSync(finalPath) && release.installer.sha256 && (await sha256File(finalPath)) === release.installer.sha256.toLowerCase())) {
      await downloadFile(release.installer.url, partPath, (progress) => {
        state.progress = progress;
        state.status = `Downloading Signal DX Logbook ${release.version}… ${progress}%`;
        publish();
      });
      if (release.installer.sha256) {
        const actual = await sha256File(partPath);
        if (actual !== release.installer.sha256.toLowerCase()) {
          rmSync(partPath, { force: true });
          throw new Error("Downloaded installer failed SHA-256 verification and was deleted.");
        }
      }
      renameSync(partPath, finalPath);
    }
    state.status = `Verified ${path.basename(finalPath)} — launching installer…`;
    publish();
    const opened = await shell.openPath(finalPath);
    if (opened) throw new Error(opened);
    setTimeout(() => app.quit(), 400);
    return snapshot();
  } catch (error) {
    rmSync(partPath, { force: true });
    state.status = `Update failed: ${error instanceof Error ? error.message : "The download stopped."}`;
    publish();
    return { ...snapshot(), ok: false, message: state.status };
  } finally {
    downloadRequest = null;
    state.downloading = false;
    state.progress = 0;
    publish();
  }
}

function startUpdates() {
  loadConfig();
  state.currentVersion = app.getVersion();
}

async function checkForUpdatesOnStartup(onStatus) {
  if (!state.checkOnStartup) return snapshot();
  if (typeof onStatus === "function") onStatus("Checking for updates...");
  const result = await checkForUpdates(false);
  if (typeof onStatus === "function") {
    onStatus(state.updateAvailable ? `Update ${state.version} available` : "Starting...");
  }
  return result;
}

function handleUpdates(action, payload) {
  if (action === "get") return snapshot();
  if (action === "set") {
    const body = payload && typeof payload === "object" ? payload : {};
    if (typeof body.checkOnStartup === "boolean") {
      state.checkOnStartup = body.checkOnStartup;
      saveConfig();
    }
    publish();
    return snapshot();
  }
  if (action === "check") return checkForUpdates(true);
  if (action === "install") return installUpdate();
  if (action === "open-release") {
    const url = state.htmlUrl || RELEASES_URL;
    if (url.startsWith("https://github.com/cjk9cjs-cyber/signal-dx-logger")) void shell.openExternal(url);
    return snapshot();
  }
  if (action === "open-readme") {
    void shell.openExternal(README_URL);
    return snapshot();
  }
  if (action === "open-howto") {
    const file = app.isPackaged
      ? path.join(process.resourcesPath, "HOWTO.pdf")
      : path.join(app.getAppPath(), "HOWTO.pdf");
    void shell.openPath(file);
    return snapshot();
  }
  if (action === "open-releases") {
    void shell.openExternal(RELEASES_URL);
    return snapshot();
  }
  if (action === "open-website") {
    void shell.openExternal(WEBSITE_URL);
    return snapshot();
  }
  return { ok: false, message: "Unknown update request." };
}

module.exports = { startUpdates, checkForUpdatesOnStartup, handleUpdates };

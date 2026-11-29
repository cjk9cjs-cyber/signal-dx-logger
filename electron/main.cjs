const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage } = require("electron");
const { readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { closeInbound, handleInbound, startInbound } = require("./inbound.cjs");
const { closeCurrent, flushAutoBackups, handleLogs } = require("./logs.cjs");
const { installMenu } = require("./menu.cjs");
const { handleService } = require("./services.cjs");
const { checkForUpdatesOnStartup, handleUpdates, startUpdates } = require("./updates.cjs");

const DEV_SERVER = "http://127.0.0.1:5173";
if (process.platform === "win32") app.setAppUserModelId("com.signaldx.logger");
const closeWaiters = new Map();
let closeToken = 0;

function waitForClose(token) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      closeWaiters.delete(token);
      resolve(null);
    }, 180_000);
    closeWaiters.set(token, (body) => {
      clearTimeout(timer);
      closeWaiters.delete(token);
      resolve(body);
    });
  });
}

function askRenderer(win, channel) {
  const token = ++closeToken;
  const waiting = waitForClose(token);
  win.webContents.send(channel, token);
  return waiting;
}

ipcMain.on("close-check-result", (_event, body) => {
  const token = body && typeof body === "object" ? body.token : undefined;
  closeWaiters.get(token)?.(body);
});

ipcMain.on("close-upload-result", (_event, body) => {
  const token = body && typeof body === "object" ? body.token : undefined;
  closeWaiters.get(token)?.(body);
});

function columnsFile() {
  return path.join(app.getPath("userData"), "columns.json");
}

function readColumns() {
  try {
    const raw = JSON.parse(readFileSync(columnsFile(), "utf8"));
    return raw && typeof raw === "object" ? raw : null;
  } catch {
    return null;
  }
}

function writeColumns(layout) {
  if (!layout || typeof layout !== "object" || Array.isArray(layout)) return false;
  const ids = Array.isArray(layout.ids) ? layout.ids.filter((id) => typeof id === "string" && id.length < 40).slice(0, 40) : [];
  const widths = {};
  if (layout.widths && typeof layout.widths === "object" && !Array.isArray(layout.widths)) {
    for (const [id, width] of Object.entries(layout.widths)) {
      if (typeof id !== "string" || id.length > 40 || typeof width !== "number" || !Number.isFinite(width)) continue;
      widths[id] = Math.min(520, Math.max(48, Math.round(width)));
    }
  }
  if (ids.length === 0) return false;
  writeFileSync(columnsFile(), JSON.stringify({ v: 3, ids, widths }));
  return true;
}

ipcMain.on("layout-get", (event) => {
  event.returnValue = readColumns();
});

ipcMain.on("layout-set", (event, layout) => {
  try {
    event.returnValue = writeColumns(layout);
  } catch {
    event.returnValue = false;
  }
});

const SPLASH_MS = 5000;

function appIcon() {
  const image = nativeImage.createFromPath(path.join(__dirname, "icon.png"));
  return image.isEmpty() ? undefined : image;
}

function createSplash() {
  const splash = new BrowserWindow({
    icon: appIcon(),
    width: 460,
    height: 300,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    center: true,
    show: false,
    alwaysOnTop: true,
    backgroundColor: "#0B1220",
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  void splash.loadFile(path.join(__dirname, "splash.html"), { query: { v: app.getVersion() } });
  return splash;
}

function setSplashStatus(splash, text) {
  if (!splash || splash.isDestroyed()) return;
  const script = `(() => { const el = document.querySelector(".status span"); if (el) el.textContent = ${JSON.stringify(String(text))}; })()`;
  splash.webContents.executeJavaScript(script).catch(() => {});
}

function createWindow() {
  const splash = createSplash();
  let splashShownAt = 0;
  let mainReady = false;
  let splashUpdateDone = false;
  let revealed = false;

  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    title: "Signal DX Logger",
    icon: appIcon(),
    backgroundColor: "#0B1220",
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  function reveal() {
    if (!mainReady || !splashShownAt || !splashUpdateDone || revealed || win.isDestroyed()) return;
    const wait = Math.max(0, SPLASH_MS - (Date.now() - splashShownAt));
    setTimeout(() => {
      if (revealed || win.isDestroyed()) return;
      revealed = true;
      if (!splash.isDestroyed()) splash.destroy();
      win.show();
      win.focus();
    }, wait);
  }

  splash.once("ready-to-show", () => {
    splashShownAt = Date.now();
    if (!splash.isDestroyed()) splash.show();
    void checkForUpdatesOnStartup((text) => setSplashStatus(splash, text))
      .catch(() => {})
      .finally(() => {
        splashUpdateDone = true;
        reveal();
      });
  });
  win.once("ready-to-show", () => {
    mainReady = true;
    reveal();
  });

  win.webContents.on("context-menu", (_event, params) => {
    const flags = params.editFlags || {};
    const template = params.isEditable
      ? [
          { role: "undo", enabled: flags.canUndo },
          { role: "redo", enabled: flags.canRedo },
          { type: "separator" },
          { role: "cut", enabled: flags.canCut },
          { role: "copy", enabled: flags.canCopy },
          { role: "paste", enabled: flags.canPaste },
          { type: "separator" },
          { role: "selectAll", enabled: flags.canSelectAll },
        ]
      : params.selectionText
        ? [{ role: "copy", enabled: flags.canCopy }]
        : [];
    if (template.length === 0) return;
    Menu.buildFromTemplate(template).popup({ window: win });
  });

  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event, url) => {
    if (!app.isPackaged && url.startsWith(DEV_SERVER)) return;
    event.preventDefault();
  });

  let allowClose = false;
  let closeBusy = false;
  win.on("close", (event) => {
    if (allowClose) {
      try {
        flushAutoBackups();
      } catch {
        /* the window still closes */
      }
      return;
    }
    event.preventDefault();
    if (closeBusy) return;
    closeBusy = true;
    void finishClose(win).finally(() => {
      if (!allowClose) closeBusy = false;
    });
  });

  async function finishClose(win) {
    const report = await askRenderer(win, "close-check");
    const unsent = Number(report?.unsent) || 0;
    const manual = report?.manual !== false;
    if (report && unsent > 0) {
      const choice = await dialog.showMessageBox(win, {
        type: "question",
        buttons: ["Upload now", "Close", "Cancel"],
        defaultId: 0,
        cancelId: 2,
        noLink: true,
        title: "LoTW",
        message: "Upload to LoTW before closing?",
        detail: manual
          ? `${unsent.toLocaleString()} ${unsent === 1 ? "QSO is" : "QSOs are"} not marked sent to LoTW. Manual uploads are on, so these were not sent automatically.`
          : `${unsent.toLocaleString()} ${unsent === 1 ? "QSO is" : "QSOs are"} still not marked sent to LoTW.`,
      });
      if (choice.response === 2) return;
      if (choice.response === 0) {
        const uploaded = await askRenderer(win, "close-upload");
        if (!uploaded?.ok) return;
      }
    }
    allowClose = true;
    win.close();
  }

  if (app.isPackaged) {
    void win.loadFile(path.join(__dirname, "../dist/index.html"));
  } else {
    void win.loadURL(DEV_SERVER);
  }
}

ipcMain.handle("logs", async (_event, action, payload) => {
  if (typeof action !== "string") return { ok: false, message: "Unknown log request." };
  try {
    return await handleLogs(action, payload);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not update the logs." };
  }
});

ipcMain.handle("updates", async (_event, action, payload) => {
  if (typeof action !== "string") return { ok: false, message: "Unknown update request." };
  try {
    return await handleUpdates(action, payload);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not check for updates." };
  }
});

ipcMain.handle("inbound", (_event, action, payload) => {
  if (typeof action !== "string") return { ok: false, message: "Unknown connection request." };
  try {
    return handleInbound(action, payload);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not change the connection." };
  }
});

ipcMain.handle("service", async (_event, pathname, body) => {
  if (typeof pathname !== "string" || !pathname.startsWith("/api/services/")) {
    return { ok: false, message: "Unknown request." };
  }
  try {
    return await handleService(pathname, body);
  } catch {
    return { ok: false, message: "That request failed." };
  }
});

app.whenReady().then(() => {
  installMenu();
  startInbound();
  startUpdates();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("before-quit", () => {
  try {
    flushAutoBackups();
  } catch {
    /* quitting still continues */
  }
  try {
    closeInbound();
  } catch {
    /* quitting still continues */
  }
  try {
    closeCurrent();
  } catch {
    /* quitting still continues */
  }
});

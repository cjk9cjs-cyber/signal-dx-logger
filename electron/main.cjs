const { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, screen } = require("electron");
const { readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { closeInbound, handleInbound, startInbound } = require("./inbound.cjs");
const { closeCurrent, flushAutoBackups, handleLogs } = require("./logs.cjs");
const { installMenu } = require("./menu.cjs");
const { handleService } = require("./services.cjs");
const { checkForUpdatesOnStartup, handleUpdates, startUpdates } = require("./updates.cjs");

const DEV_SERVER = "http://127.0.0.1:5173";
app.setPath("userData", path.join(app.getPath("appData"), "signal-dx-logger"));
if (process.platform === "win32") app.setAppUserModelId("com.signaldx.logger");
const closeWaiters = new Map();
let closeToken = 0;

function waitForClose(token) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      closeWaiters.delete(token);
      resolve(null);
    }, 480_000);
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

function windowFile() {
  return path.join(app.getPath("userData"), "window.json");
}

function readWindowState() {
  try {
    const raw = JSON.parse(readFileSync(windowFile(), "utf8"));
    const width = Number(raw?.width);
    const height = Number(raw?.height);
    if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
    const state = {
      width: Math.min(16000, Math.max(960, Math.round(width))),
      height: Math.min(16000, Math.max(640, Math.round(height))),
      maximized: raw.maximized === true,
      fullscreen: raw.fullscreen === true,
    };
    const x = Number(raw.x);
    const y = Number(raw.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      state.x = Math.round(x);
      state.y = Math.round(y);
    }
    return state;
  } catch {
    return null;
  }
}

function windowOnScreen(state) {
  if (!Number.isFinite(state.x) || !Number.isFinite(state.y)) return false;
  return screen.getAllDisplays().some((display) => {
    const area = display.workArea;
    return state.x < area.x + area.width && state.x + state.width > area.x && state.y < area.y + area.height && state.y + state.height > area.y;
  });
}

function writeWindowState(state) {
  writeFileSync(windowFile(), JSON.stringify(state));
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
  const version = Number.isInteger(layout.v) ? layout.v : 4;
  writeFileSync(columnsFile(), JSON.stringify({ v: version, ids, widths }));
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

  const savedWindow = readWindowState();
  const placed = savedWindow !== null && windowOnScreen(savedWindow);
  const win = new BrowserWindow({
    width: savedWindow?.width ?? 1280,
    height: savedWindow?.height ?? 840,
    ...(placed ? { x: savedWindow.x, y: savedWindow.y } : {}),
    minWidth: 960,
    minHeight: 640,
    title: "Signal DX Logbook",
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
  let normalBounds = win.getBounds();
  let windowSaveTimer = null;

  function rememberWindow() {
    if (win.isDestroyed()) return;
    const fullscreen = win.isFullScreen();
    const maximized = win.isMaximized();
    if (!fullscreen && !maximized) normalBounds = win.getBounds();
    try {
      writeWindowState({
        x: Math.round(normalBounds.x),
        y: Math.round(normalBounds.y),
        width: Math.round(normalBounds.width),
        height: Math.round(normalBounds.height),
        maximized,
        fullscreen,
      });
    } catch {
      /* the next launch uses the default size */
    }
  }

  function scheduleWindowSave() {
    clearTimeout(windowSaveTimer);
    windowSaveTimer = setTimeout(rememberWindow, 400);
  }

  win.on("resize", scheduleWindowSave);
  win.on("move", scheduleWindowSave);
  win.on("maximize", rememberWindow);
  win.on("unmaximize", rememberWindow);
  win.on("enter-full-screen", rememberWindow);
  win.on("leave-full-screen", rememberWindow);

  function reveal() {
    if (!mainReady || !splashShownAt || !splashUpdateDone || revealed || win.isDestroyed()) return;
    const wait = Math.max(0, SPLASH_MS - (Date.now() - splashShownAt));
    setTimeout(() => {
      if (revealed || win.isDestroyed()) return;
      revealed = true;
      if (!splash.isDestroyed()) splash.destroy();
      if (savedWindow?.fullscreen) win.setFullScreen(true);
      else if (savedWindow?.maximized) win.maximize();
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
      clearTimeout(windowSaveTimer);
      rememberWindow();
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

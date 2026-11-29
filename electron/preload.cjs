const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("signalDx", {
  service(path, body) {
    return ipcRenderer.invoke("service", path, body);
  },
  logs(action, payload) {
    return ipcRenderer.invoke("logs", action, payload);
  },
  updates(action, payload) {
    return ipcRenderer.invoke("updates", action, payload);
  },
  inbound(action, payload) {
    return ipcRenderer.invoke("inbound", action, payload);
  },
  onInbound(callback) {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("inbound", listener);
    return () => ipcRenderer.removeListener("inbound", listener);
  },
  layoutGet() {
    return ipcRenderer.sendSync("layout-get");
  },
  layoutSet(layout) {
    return ipcRenderer.sendSync("layout-set", layout);
  },
  onMenu(callback) {
    const listener = (_event, action) => {
      if (typeof action === "string") callback(action);
    };
    ipcRenderer.on("menu", listener);
    return () => ipcRenderer.removeListener("menu", listener);
  },
  onCloseCheck(callback) {
    const listener = (_event, token) => {
      Promise.resolve()
        .then(() => callback())
        .then((result) => ipcRenderer.send("close-check-result", { token, manual: result?.manual !== false, unsent: Number(result?.unsent) || 0 }))
        .catch(() => ipcRenderer.send("close-check-result", { token, manual: true, unsent: 0 }));
    };
    ipcRenderer.on("close-check", listener);
    return () => ipcRenderer.removeListener("close-check", listener);
  },
  onCloseUpload(callback) {
    const listener = (_event, token) => {
      Promise.resolve()
        .then(() => callback())
        .then((result) => ipcRenderer.send("close-upload-result", { token, ok: result?.ok !== false }))
        .catch(() => ipcRenderer.send("close-upload-result", { token, ok: false }));
    };
    ipcRenderer.on("close-upload", listener);
    return () => ipcRenderer.removeListener("close-upload", listener);
  },
});

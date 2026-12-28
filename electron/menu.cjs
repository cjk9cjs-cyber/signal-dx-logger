const { BrowserWindow, Menu } = require("electron");

function send(action) {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  win?.webContents.send("menu", action);
}

function installMenu() {
  const template = [
    {
      label: "File",
      submenu: [
        { label: "Databases…", accelerator: "Ctrl+L", click: () => send("logs") },
        { type: "separator" },
        { label: "Import ADIF or ADIX…", accelerator: "Ctrl+I", click: () => send("import") },
        {
          label: "Export",
          submenu: [
            { label: "ADIF", accelerator: "Ctrl+E", click: () => send("export") },
            { label: "ADIX", accelerator: "Ctrl+Shift+E", click: () => send("export-adix") },
            { label: "Cabrillo v3.0…", click: () => send("export-cabrillo") },
          ],
        },
        { type: "separator" },
        { label: "Backup database…", click: () => send("db:backup") },
        { label: "Restore database…", click: () => send("db:restore") },
        { type: "separator" },
        { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        { label: "Awards", accelerator: "Ctrl+Shift+A", click: () => send("awards") },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Logbook",
      submenu: [
        { label: "Add QSO…", accelerator: "Ctrl+N", click: () => send("add-qso") },
        { label: "QRZ lookup", accelerator: "Ctrl+Shift+Q", click: () => send("qrz-lookup") },
        { label: "Send selected to LoTW", click: () => send("lotw-selected") },
        { label: "Send selected to QSL Shack", click: () => send("qslshack-selected") },
        { type: "separator" },
        { label: "Settings…", accelerator: "Ctrl+,", click: () => send("settings:station") },
        { type: "separator" },
        { label: "LoTW…", click: () => send("settings:lotw") },
        { label: "eQSL…", click: () => send("settings:eqsl") },
        { label: "Club Log…", click: () => send("settings:clublog") },
        { label: "QSL Shack…", click: () => send("settings:qslshack") },
        { label: "QRZ…", click: () => send("settings:qrz") },
        { type: "separator" },
        { label: "Connections…", click: () => send("settings:connect") },
      ],
    },
    {
      label: "Tools",
      submenu: [
        { label: "Check database", click: () => send("db:check") },
        { label: "Compact database", click: () => send("db:compact") },
        { label: "Remove duplicate QSOs", click: () => send("db:dedupe") },
      ],
    },
    {
      label: "Help",
      submenu: [
        { label: "How to use Signal DX Logbook", click: () => send("howto") },
        { label: "About Signal DX Logbook", click: () => send("about") },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

module.exports = { installMenu };

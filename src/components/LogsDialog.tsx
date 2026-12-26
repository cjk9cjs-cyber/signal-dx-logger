import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { backupStatus, chooseBackupFolder, logFileInfo, resetBackupFolder, setAutoBackup, type AutoBackup, type BackupStatus, type DatabaseTool, type LogFile } from "../db.ts";

export function LogPicker({
  logs,
  active,
  onOpen,
  onBackup,
  onBackupFolder,
  onRestore,
  onManage,
  onRename,
}: {
  logs: LogFile[];
  active: LogFile;
  onOpen: (id: string) => Promise<void>;
  onBackup: () => void;
  onBackupFolder: () => void;
  onRestore: () => void;
  onManage: () => void;
  onRename: (id: string, name: string) => Promise<void>;
}) {
  const [width, setWidth] = useState(() => loadDbWidth());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const cancelRename = useRef(false);

  function beginRename(log: LogFile) {
    cancelRename.current = false;
    setEditingId(log.id);
    setDraft(log.name);
  }

  async function commitRename() {
    const id = editingId;
    const next = draft.trim();
    setEditingId(null);
    if (!id || cancelRename.current) return;
    const current = logs.find((log) => log.id === id);
    if (!current || next.length === 0 || next === current.name) return;
    await onRename(id, next);
  }

  function startResize(event: ReactPointerEvent<HTMLSpanElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const start = width;
    let next = start;
    document.body.classList.add("db-resizing");
    function move(ev: { clientX: number }) {
      next = clampDbWidth(start + ev.clientX - startX);
      const panel = document.querySelector(".db-list");
      if (panel instanceof HTMLElement) panel.style.width = `${next}px`;
    }
    let finished = false;
    function up() {
      if (finished) return;
      finished = true;
      document.body.classList.remove("db-resizing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("mouseup", up);
      setWidth(next);
      localStorage.setItem(DB_WIDTH_KEY, String(next));
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("mousemove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("mouseup", up);
  }

  return (
    <aside className="db-list" aria-label="Databases" style={{ width }}>
      <h2>Databases</h2>
      <div className="db-list-items" role="listbox">
        {logs.map((log) => (
          editingId === log.id ? (
            <input
              key={log.id}
              value={draft}
              autoFocus
              aria-label={`Rename ${log.name}`}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => void commitRename()}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") {
                  cancelRename.current = true;
                  setEditingId(null);
                }
              }}
            />
          ) : (
            <button
              key={log.id}
              type="button"
              role="option"
              aria-selected={log.id === active.id}
              className={log.id === active.id ? "on" : undefined}
              title="Double-click to rename"
              onClick={() => {
                if (log.id !== active.id) void onOpen(log.id);
              }}
              onDoubleClick={() => beginRename(log)}
            >
              <span>{log.name}</span>
              {log.id === active.id ? <span className="db-default">Default</span> : null}
            </button>
          )
        ))}
      </div>
      <div className="db-list-actions">
        <button type="button" className="ghost" onClick={onBackup}>Backup…</button>
        <button type="button" className="ghost" onClick={onBackupFolder} title="Choose where automatic backups are saved">Backup folder…</button>
        <button type="button" className="ghost" onClick={onRestore}>Restore…</button>
        <button type="button" className="ghost" onClick={() => beginRename(active)}>Rename</button>
        <button type="button" className="ghost" onClick={onManage}>Manage…</button>
      </div>
      <span
        className="db-list-resize"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize databases"
        onPointerDown={startResize}
        onDoubleClick={() => {
          setWidth(DB_WIDTH_DEFAULT);
          localStorage.setItem(DB_WIDTH_KEY, String(DB_WIDTH_DEFAULT));
        }}
      />
    </aside>
  );
}

const DB_WIDTH_KEY = "signal-dx-db-list-width";
const DB_WIDTH_DEFAULT = 188;

function clampDbWidth(value: number) {
  return Math.min(480, Math.max(140, Math.round(value)));
}

function loadDbWidth() {
  const width = Number(localStorage.getItem(DB_WIDTH_KEY));
  return Number.isFinite(width) ? clampDbWidth(width) : DB_WIDTH_DEFAULT;
}

export function LogsDialog({
  logs,
  activeId,
  folder,
  onOpen,
  onCreate,
  onRename,
  onRemove,
  onTool,
  onRestoreAuto,
  onClose,
}: {
  logs: LogFile[];
  activeId: string;
  folder: string;
  onOpen: (id: string) => Promise<void>;
  onCreate: (name: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onTool: (action: DatabaseTool) => Promise<string>;
  onRestoreAuto: (file: string) => Promise<void>;
  onClose: () => void;
}) {
  const active = logs.find((log) => log.id === activeId);
  const [name, setName] = useState("");
  const [rename, setRename] = useState(active?.name ?? "");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [toolNote, setToolNote] = useState("");
  const [fileInfo, setFileInfo] = useState("");
  const [autoOn, setAutoOn] = useState(true);
  const [backupFolder, setBackupFolder] = useState("");
  const [customFolder, setCustomFolder] = useState(false);
  const [recent, setRecent] = useState<AutoBackup[]>([]);

  function applyBackup(status: BackupStatus) {
    setAutoOn(status.enabled);
    setBackupFolder(status.folder);
    setCustomFolder(status.custom);
    setRecent(status.recent);
  }

  useEffect(() => {
    let cancel = false;
    void logFileInfo()
      .then((info) => {
        if (!cancel) setFileInfo(`${info.qsos.toLocaleString()} QSOs · ${formatBytes(info.bytes)} · ${info.file}`);
      })
      .catch(() => {
        if (!cancel) setFileInfo("");
      });
    return () => {
      cancel = true;
    };
  }, [activeId, toolNote]);

  useEffect(() => {
    setRename(active?.name ?? "");
    setConfirm("");
  }, [activeId, active?.name]);

  useEffect(() => {
    let cancel = false;
    void backupStatus()
      .then((status) => {
        if (cancel) return;
        applyBackup(status);
      })
      .catch(() => {
        if (!cancel) setRecent([]);
      });
    return () => {
      cancel = true;
    };
  }, [activeId, toolNote]);

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update the logs.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="dialog" role="dialog" aria-labelledby="logs-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="dialog-head">
          <h2 id="logs-title">Logs</h2>
          <button type="button" className="text-button" onClick={onClose}>Close</button>
        </div>
        <p className="plain">Each log is its own database file on this computer. The logbook that is open is the default. New contacts are saved there, and that logbook opens next time.</p>
        <div className="log-list">
          {logs.map((log) => (
            <button
              key={log.id}
              type="button"
              className={log.id === activeId ? "ghost on" : "ghost"}
              disabled={Boolean(busy)}
              onClick={() => void run("open", () => onOpen(log.id))}
            >
              {log.name}{log.id === activeId ? " · Default" : ""}
            </button>
          ))}
        </div>
        <div className="log-create">
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="New log name" />
          <button
            type="button"
            className="ghost"
            disabled={Boolean(busy) || name.trim().length === 0}
            onClick={() => void run("create", async () => {
              await onCreate(name.trim());
              setName("");
            })}
          >
            Create
          </button>
        </div>
        {active ? (
          <div className="log-create">
            <input value={rename} onChange={(event) => setRename(event.target.value)} aria-label="Rename this logbook" placeholder="Logbook name" />
            <button
              type="button"
              className="ghost"
              disabled={Boolean(busy) || rename.trim().length === 0 || rename.trim() === active.name}
              onClick={() => void run("rename", () => onRename(active.id, rename.trim()))}
            >
              Rename
            </button>
          </div>
        ) : null}
        <div className="database-tools">
          <strong>Database</strong>
          <p>{fileInfo || "Reading the open database…"}</p>
          <label className="check-line">
            <input
              type="checkbox"
              checked={autoOn}
              disabled={Boolean(busy)}
              onChange={(event) => {
                const enabled = event.target.checked;
                setAutoOn(enabled);
                void run("auto", async () => {
                  applyBackup(await setAutoBackup(enabled));
                  setToolNote(enabled ? "Automatic backups are on." : "Automatic backups are off.");
                });
              }}
            />
            Back up databases automatically
          </label>
          <p>A copy is saved when you close Signal DX Logbook. Another copy is saved about 20 seconds after a database changes. The last 14 copies of each database are kept. Restore adds that copy as a new database and opens it.</p>
          <strong>Automatic backup folder</strong>
          <div className="backup-folder">
            <span>{backupFolder || "The default folder on this computer"}</span>
            <button
              type="button"
              className="ghost"
              disabled={Boolean(busy)}
              onClick={() => void run("folder", async () => {
                const previous = backupFolder;
                const status = await chooseBackupFolder();
                applyBackup(status);
                if (status.folder !== previous) setToolNote("Automatic backups use that folder.");
              })}
            >
              Choose folder…
            </button>
            {customFolder ? (
              <button
                type="button"
                className="ghost"
                disabled={Boolean(busy)}
                onClick={() => void run("folder", async () => {
                  applyBackup(await resetBackupFolder());
                  setToolNote("Automatic backups use the default folder.");
                })}
              >
                Use default folder
              </button>
            ) : null}
          </div>
          {recent.length > 0 ? (
            <div className="backup-list">
              {recent.map((item) => (
                <div key={item.file} className="backup-row">
                  <span>{item.name} · {backupWhen(item.when)} · {formatBytes(item.bytes)}</span>
                  <button
                    type="button"
                    className="ghost"
                    disabled={Boolean(busy)}
                    onClick={() => void run("restore", () => onRestoreAuto(item.file))}
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p>No automatic backup yet.</p>
          )}
          <div className="service-actions">
            <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run("check", async () => setToolNote(await onTool("check")))}>Check</button>
            <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run("compact", async () => setToolNote(await onTool("compact")))}>Compact</button>
            <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run("backup", async () => setToolNote(await onTool("backup")))}>Backup</button>
            <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run("restore", async () => setToolNote(await onTool("restore")))}>Restore</button>
            <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run("dedupe", async () => setToolNote(await onTool("dedupe")))}>Remove duplicates</button>
          </div>
          {toolNote ? <p className="service-result">{toolNote}</p> : null}
        </div>
        <div className="danger-zone">
          <div>
            <strong>Delete this log</strong>
            <p>Removes {active?.name ?? "this log"} and its QSOs from this computer. The other logs stay.</p>
          </div>
          <div className="clear-row">
            <input value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder={active?.name ?? "Log name"} />
            <button
              type="button"
              className="danger-button"
              disabled={Boolean(busy) || !active || confirm !== active.name || logs.length < 2}
              onClick={() => {
                if (!active) return;
                void run("delete", () => onRemove(active.id));
              }}
            >
              Delete
            </button>
          </div>
        </div>
        {error ? <p className="service-result">{error}</p> : null}
        <p className="plain note">{folder}</p>
      </div>
    </div>
  );
}

function backupWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

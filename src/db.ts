import type { LogBridgeResult } from "./services/client.ts";
import { loadSettings, settingsFromUnknown } from "./settings.ts";
import type { QslFlag, Qso, Settings } from "./types.ts";

const LEGACY_DB = "signal-dx-logger";
const LEGACY_STORE = "qsos";

export type LogFile = { id: string; name: string };

export type LogSnapshot = {
  folder: string;
  active: LogFile;
  logs: LogFile[];
  settings: Settings;
  qsos: Qso[];
};

function flag(value: string | undefined): QslFlag {
  return value === "Y" ? "Y" : "N";
}

export function completeQso(qso: Qso): Qso {
  return {
    ...qso,
    qslSent: flag(qso.qslSent),
    qslRcvd: flag(qso.qslRcvd),
    lotwSent: flag(qso.lotwSent),
    lotwRcvd: flag(qso.lotwRcvd),
    eqslSent: flag(qso.eqslSent),
    eqslRcvd: flag(qso.eqslRcvd),
    clublogSent: flag(qso.clublogSent),
    qslshackSent: flag(qso.qslshackSent),
    qrzSent: flag(qso.qrzSent),
    exchSent: qso.exchSent ?? "",
    exchRcvd: qso.exchRcvd ?? "",
    myRig: qso.myRig ?? "",
    antenna: qso.antenna ?? "",
  };
}

function bridge() {
  const api = window.signalDx?.logs;
  if (!api) throw new Error("Logs are stored by the desktop app.");
  return api;
}

async function call(action: string, payload?: unknown): Promise<LogBridgeResult> {
  const result = await bridge()(action, payload);
  if (!result?.ok) throw new Error(result?.message || "Could not update the logs.");
  return result;
}

function snapshotFrom(result: LogBridgeResult): LogSnapshot {
  if (!result.active || !result.logs || !result.folder) throw new Error("Could not open a log.");
  const qsos = (result.qsos ?? []).filter((row): row is Qso => Boolean(row) && typeof row === "object").map((row) => completeQso(row));
  return {
    folder: result.folder,
    active: result.active,
    logs: result.logs,
    settings: settingsFromUnknown(result.settings),
    qsos,
  };
}

function legacyQsos(): Promise<Qso[]> {
  return new Promise((resolve) => {
    const request = indexedDB.open(LEGACY_DB, 1);
    request.onerror = () => resolve([]);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE)) db.createObjectStore(LEGACY_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LEGACY_STORE)) {
        resolve([]);
        return;
      }
      const read = db.transaction(LEGACY_STORE, "readonly").objectStore(LEGACY_STORE).getAll();
      read.onsuccess = () => resolve((read.result as Qso[]).map(completeQso));
      read.onerror = () => resolve([]);
    };
  });
}

export async function openDesktopLog(): Promise<LogSnapshot> {
  const result = await call("openActive");
  let snapshot = snapshotFrom(result);
  if (result.legacy && snapshot.qsos.length === 0) {
    const oldQsos = await legacyQsos();
    const oldSettings = loadSettings();
    if (oldQsos.length > 0) await call("saveQsos", { qsos: oldQsos });
    if (oldSettings.myCall || oldSettings.myGrid || oldSettings.myRig || oldSettings.myAntenna) {
      await call("saveSettings", { settings: oldSettings });
    }
    await call("markLegacy");
    if (oldQsos.length > 0 || oldSettings.myCall) snapshot = snapshotFrom(await call("openActive"));
  }
  return snapshot;
}

export async function createLog(name: string): Promise<LogSnapshot> {
  return snapshotFrom(await call("create", { name }));
}

export async function openLog(id: string): Promise<LogSnapshot> {
  return snapshotFrom(await call("open", { id }));
}

export async function renameLog(id: string, name: string): Promise<LogSnapshot> {
  return snapshotFrom(await call("rename", { id, name }));
}

export async function removeLog(id: string): Promise<LogSnapshot> {
  return snapshotFrom(await call("remove", { id }));
}

export async function saveSettings(settings: Settings): Promise<void> {
  await call("saveSettings", { settings });
}

export async function saveQso(qso: Qso): Promise<void> {
  await call("saveQso", { qso });
}

export async function saveQsos(qsos: Qso[]): Promise<void> {
  if (qsos.length === 0) return;
  await call("saveQsos", { qsos });
}

export async function deleteQso(id: string): Promise<void> {
  await call("deleteQso", { id });
}

export async function deleteQsos(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await call("deleteQsos", { ids });
}

export async function clearQsos(): Promise<void> {
  await call("clearQsos");
}

export type DatabaseTool = "check" | "compact" | "backup" | "restore" | "dedupe";

export type LogFileInfo = { qsos: number; bytes: number; file: string };

export async function logFileInfo(): Promise<LogFileInfo> {
  const result = await call("info");
  return { qsos: result.count ?? 0, bytes: result.bytes ?? 0, file: result.file ?? "" };
}

export type AutoBackup = { file: string; id: string; name: string; when: string; bytes: number };

export type BackupStatus = { enabled: boolean; folder: string; custom: boolean; keep: number; error: string; recent: AutoBackup[]; message?: string };

function backupFrom(result: LogBridgeResult): BackupStatus {
  return {
    enabled: result.enabled !== false,
    folder: result.backupFolder ?? "",
    custom: result.custom === true,
    keep: result.keep ?? 14,
    error: result.error ?? "",
    recent: result.recent ?? [],
    message: result.message,
  };
}

export async function backupStatus(): Promise<BackupStatus> {
  return backupFrom(await call("backupStatus"));
}

export async function setAutoBackup(enabled: boolean): Promise<BackupStatus> {
  return backupFrom(await call("backupSet", { enabled }));
}

export async function chooseBackupFolder(): Promise<BackupStatus> {
  return backupFrom(await call("backupFolder"));
}

export async function resetBackupFolder(): Promise<BackupStatus> {
  return backupFrom(await call("backupFolder", { clear: true }));
}

export async function restoreAutoBackup(file: string): Promise<LogSnapshot> {
  return snapshotFrom(await call("restoreAuto", { file }));
}

export async function databaseTool(action: DatabaseTool): Promise<{ message: string; snapshot?: LogSnapshot; info?: LogFileInfo }> {
  const result = await call(action);
  const info = { qsos: result.count ?? result.qsos?.length ?? 0, bytes: result.bytes ?? 0, file: result.file ?? "" };
  const snapshot = result.active && result.logs && result.folder ? snapshotFrom(result) : undefined;
  return { message: result.message ?? "", snapshot, info };
}

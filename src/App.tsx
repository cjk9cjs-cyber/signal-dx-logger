import { useEffect, useMemo, useRef, useState } from "react";
import { dupeKey, exportAdif, exportAdix, parseLog } from "./adif.ts";
import { summarizeAwards } from "./awards.ts";
import { BANDS, MODES } from "./bands.ts";
import { lookupFcc } from "./callook.ts";
import { AboutDialog } from "./components/AboutDialog.tsx";
import { CabrilloDialog } from "./components/CabrilloDialog.tsx";
import { AwardsPanel } from "./components/AwardsPanel.tsx";
import { EntryForm } from "./components/EntryForm.tsx";
import { LogTable } from "./components/LogTable.tsx";
import { SettingsDialog, type SettingsTab } from "./components/SettingsDialog.tsx";
import { LogPicker, LogsDialog } from "./components/LogsDialog.tsx";
import { chooseBackupFolder, clearQsos, createLog, databaseTool, deleteQso, deleteQsos, openDesktopLog, openLog, removeLog, renameLog, restoreAutoBackup, saveQso, saveQsos, saveSettings, type DatabaseTool, type LogFile, type LogSnapshot } from "./db.ts";
import { placeRemoteQso, qsoFromRemote, qsosFromAdif } from "./inboundLog.ts";
import type { InboundStatus, UpdateStatus } from "./services/client.ts";
import { postService } from "./services/client.ts";
import { applyQrzRecord, fillEmptyQrz } from "./qrzFill.ts";
import { allEntities, callookTarget, operatorCall } from "./dxcc.ts";
import { applyFcc, applyQrzToForm, emptyForm, formFromQso, qsoFromForm, reduceForm } from "./formLogic.ts";
import { DEFAULT_SETTINGS } from "./settings.ts";
import { flushLayout } from "./columns.ts";
import { UPLOADS_ENABLED } from "./release.ts";
import { runOnline, type ServiceAction, type ServiceProgress } from "./services/run.ts";
import { contactStatus } from "./status.ts";
import type { FormState, Qso, Settings } from "./types.ts";

const ENTITIES = allEntities();
const ENTITY_IDS = new Set(ENTITIES.map((entity) => entity.id));

function countriesIn(rows: Qso[]): number {
  const seen = new Set<number>();
  for (const qso of rows) {
    if (qso.dxcc != null && ENTITY_IDS.has(qso.dxcc)) seen.add(qso.dxcc);
  }
  return seen.size;
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [qsos, setQsos] = useState<Qso[]>([]);
  const [form, setForm] = useState<FormState>(() => emptyForm(DEFAULT_SETTINGS));
  const [logs, setLogs] = useState<LogFile[]>([]);
  const [activeLog, setActiveLog] = useState<LogFile | null>(null);
  const [logFolder, setLogFolder] = useState("");
  const [logsOpen, setLogsOpen] = useState(false);
  const [editing, setEditing] = useState<Qso | null>(null);
  const [query, setQuery] = useState("");
  const [bandFilter, setBandFilter] = useState("all");
  const [modeFilter, setModeFilter] = useState("all");
  const [awardsOpen, setAwardsOpen] = useState(() => window.innerWidth >= 1280);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [entryOpen, setEntryOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateStatus>({ ok: true, currentVersion: "1.2.10", checkOnStartup: true });
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("station");
  const importRef = useRef<HTMLInputElement>(null);
  const commands = useRef<(command: string) => void>(() => {});
  const liveQsos = useRef<Qso[]>([]);
  const settingsRef = useRef(settings);
  const qrzLookedUp = useRef("");
  const schedulePush = useRef<(ids: string[]) => void>(() => {});
  const flushPush = useRef<(lotw: boolean) => Promise<boolean>>(async () => true);
  const uploadAllLotw = useRef<() => Promise<boolean>>(async () => true);
  const inboundQueue = useRef(Promise.resolve());
  const [inbound, setInbound] = useState({
    enabled: true,
    receiveEnabled: true,
    receivePort: 2333,
    sendEnabled: true,
    sendAddress: "127.0.0.1",
    sendPort: 2331,
    port: 2333,
    udpPort: 2333,
    httpPort: 7701,
    host: "127.0.0.1",
    listening: false,
    udpListening: false,
    httpListening: false,
    error: "",
    program: "",
  });
  const [toast, setToast] = useState("");
  const [toastSticky, setToastSticky] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [qrzBusy, setQrzBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [cabrilloOpen, setCabrilloOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);
  const selectionAnchor = useRef<string | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmGroupDelete, setConfirmGroupDelete] = useState(false);
  const [lotwAlert, setLotwAlert] = useState<{ count: number; message: string } | null>(null);
  const [lotwResending, setLotwResending] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!exportOpen) return;
    const close = (event: MouseEvent) => {
      if (!exportRef.current?.contains(event.target as Node)) setExportOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [exportOpen]);

  useEffect(() => {
    openDesktopLog()
      .then((snapshot) => applySnapshot(snapshot, false))
      .catch(() => setToast("Could not open the log on this computer."))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    const unsubscribe = window.signalDx?.onMenu((command) => commands.current(command));
    return () => unsubscribe?.();
  }, []);

  useEffect(() => {
    liveQsos.current = qsos;
  }, [qsos]);

  useEffect(() => {
    if (!confirmGroupDelete) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setConfirmGroupDelete(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [confirmGroupDelete]);

  useEffect(() => {
    let stop = false;
    void window.signalDx?.inbound("get").then((status) => {
      if (!stop && status.ok) setInbound(inboundFrom(status));
    });
    void window.signalDx?.updates("get").then((status) => {
      if (stop || !status?.ok) return;
      setUpdateInfo((current) => (status.updateAvailable || status.checking || !current.updateAvailable ? status : current));
    });
    const unsubscribe = window.signalDx?.onInbound((event) => {
      if (event.kind === "status") {
        if (event.ok !== false) setInbound(inboundFrom(event));
        return;
      }
      if (event.kind === "update") {
        setUpdateInfo(event);
        return;
      }
      inboundQueue.current = inboundQueue.current
        .then(async () => {
          const settingsNow = settingsRef.current;
          const rows = event.kind === "adif"
            ? qsosFromAdif(event.adif, settingsNow)
            : [qsoFromRemote(event.qso, settingsNow)].filter((qso): qso is Qso => qso !== null);
          let added = "";
          let changed = false;
          for (const qso of rows) {
            const placed = placeRemoteQso(liveQsos.current, qso, event.kind === "adif");
            if (!placed.saved) continue;
            changed = true;
            liveQsos.current = placed.qsos;
            setQsos(sortQsos(placed.qsos));
            const stored = await withQrzName(placed.saved);
            await saveQso(stored);
            if (stored !== placed.saved) {
              liveQsos.current = liveQsos.current.map((item) => (item.id === stored.id ? stored : item));
              setQsos(sortQsos(liveQsos.current));
            }
            if (placed.added) {
              added = stored.call;
              schedulePush.current([stored.id]);
            }
          }
          const message = added
            ? `${added} logged.`
            : changed
              ? "Updated a contact already in the log."
              : rows.length === 0
                ? "A contact needs a callsign, date, and time."
                : "That contact is already in the log.";
          if (added) setToast(`${added} logged from ${event.program || "another program"}.`);
          if (event.requestId) {
            await window.signalDx?.inbound("result", { requestId: event.requestId, ok: rows.length > 0, message, added: Boolean(added) });
          }
        })
        .catch(() => setToast("A contact from another program could not be saved."));
    });
    return () => {
      stop = true;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!toast || toastSticky) return;
    const timer = window.setTimeout(() => setToast(""), 4200);
    return () => window.clearTimeout(timer);
  }, [toast, toastSticky]);

  useEffect(() => {
    if (editing) return;
    const target = callookTarget(form.call);
    if (!target) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void lookupFcc(target, controller.signal).then((info) => {
        if (!info) return;
        setForm((current) => (callookTarget(current.call) === target ? applyFcc(current, info) : current));
      });
    }, 450);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [form.call, editing]);

  useEffect(() => {
    if (editing || !entryOpen) return;
    const call = operatorCall(form.call);
    if (call.length < 3) return;
    const account = settingsRef.current.qrz;
    if (!account.username.trim() || !account.password) return;
    qrzLookedUp.current = "";
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void postService("/api/services/qrz/lookup", {
        username: account.username.trim(),
        password: account.password,
        calls: [call],
      }).then((result) => {
        if (cancelled || !result.ok) return;
        const info = (result.records ?? []).find((record) => record.call.toUpperCase() === call);
        if (!info) return;
        qrzLookedUp.current = call;
        setForm((current) => (operatorCall(current.call) === call ? applyQrzToForm(current, info) : current));
      });
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [form.call, editing, entryOpen]);

  useEffect(() => {
    function onDragOver(event: DragEvent) {
      if (![...((event.dataTransfer?.types) ?? [])].includes("Files")) return;
      event.preventDefault();
      setDragOver(true);
    }
    function onDragLeave() {
      setDragOver(false);
    }
    function onDrop(event: DragEvent) {
      if (!event.dataTransfer?.files?.length) return;
      event.preventDefault();
      setDragOver(false);
      const file = event.dataTransfer.files[0];
      if (file) void importFile(file);
    }
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  });

  const awards = useMemo(() => summarizeAwards(qsos, ENTITIES.map((entity) => ({ ...entity }))), [qsos]);
  const status = useMemo(
    () => contactStatus(form.call, form.band, form.mode, qsos, editing?.id),
    [form.call, form.band, form.mode, qsos, editing?.id],
  );
  const filtered = useMemo(() => {
    const needle = query.trim().toUpperCase();
    return qsos.filter((qso) => {
      if (bandFilter !== "all" && qso.band !== bandFilter) return false;
      if (modeFilter !== "all" && qso.mode !== modeFilter) return false;
      if (!needle) return true;
      return [qso.call, qso.name, qso.qth, qso.country, qso.comment, qso.grid, qso.state, qso.mode, qso.band]
        .join(" ")
        .toUpperCase()
        .includes(needle);
    });
  }, [qsos, query, bandFilter, modeFilter]);

  settingsRef.current = settings;

  function applySnapshot(snapshot: LogSnapshot, resetEntry: boolean) {
    const rows = sortQsos(snapshot.qsos);
    liveQsos.current = rows;
    setLogs(snapshot.logs);
    setActiveLog(snapshot.active);
    setLogFolder(snapshot.folder);
    setSettings(snapshot.settings);
    setQsos(rows);
    setSelectedIds([]);
    selectionAnchor.current = null;
    if (!resetEntry) return;
    setEditing(null);
    setConfirmDelete(false);
    setForm((current) => {
      const next = emptyForm(snapshot.settings);
      next.band = current.band;
      next.freq = current.freq;
      next.mode = current.mode;
      next.rstSent = current.rstSent;
      next.rstRcvd = current.rstRcvd;
      return next;
    });
  }

  async function updateSettings(next: Settings) {
    setForm((current) => ({
      ...current,
      operator: current.operator === settings.myCall ? next.myCall : current.operator,
      myGrid: current.myGrid === settings.myGrid ? next.myGrid : current.myGrid,
      txPower: current.txPower === settings.txPower ? next.txPower : current.txPower,
      myRig: current.myRig === settings.myRig ? next.myRig : current.myRig,
      antenna: current.antenna === settings.myAntenna ? next.myAntenna : current.antenna,
    }));
    setSettings(next);
    try {
      await saveSettings(next);
    } catch {
      setToast("Could not save station settings.");
    }
  }

  async function withQrzName(qso: Qso, fillAnyway = false): Promise<Qso> {
    if (!fillAnyway && qso.name.trim()) return qso;
    const call = operatorCall(qso.call);
    if (!call) return qso;
    const account = settingsRef.current.qrz;
    if (!account.username.trim() || !account.password) return qso;
    const result = await postService("/api/services/qrz/lookup", {
      username: account.username.trim(),
      password: account.password,
      calls: [call],
    });
    if (!result.ok) {
      if (result.message) setToast(result.message);
      return qso;
    }
    const info = (result.records ?? []).find((record) => record.call.toUpperCase() === call);
    if (!info || (!fillAnyway && !info.name.trim())) return qso;
    return fillEmptyQrz(qso, info) ?? qso;
  }

  async function logCurrent() {
    if (!loaded || form.call.trim().length < 3) return;
    const drafted = qsoFromForm(form, editing ?? undefined);
    const already = !editing && qrzLookedUp.current === operatorCall(drafted.call);
    const qso = already ? drafted : await withQrzName(drafted, !editing);
    try {
      await saveQso(qso);
    } catch {
      setToast("Could not save that QSO.");
      return;
    }
    setQsos((current) =>
      sortQsos(editing ? current.map((item) => (item.id === qso.id ? qso : item)) : [qso, ...current]),
    );
    setToast(editing ? `Updated ${qso.call}` : `Logged ${qso.call}`);
    if (!editing) void window.signalDx?.inbound("forward", { qso });
    const next = emptyForm(settings);
    next.band = form.band;
    next.freq = form.freq;
    next.mode = form.mode;
    next.rstSent = form.rstSent;
    next.rstRcvd = form.rstRcvd;
    setForm(next);
    setEditing(null);
    setConfirmDelete(false);
    setEntryOpen(false);
    setFocusToken((token) => token + 1);
    if (!editing) schedulePush.current([qso.id]);
  }

  function openAdd() {
    setEditing(null);
    setConfirmDelete(false);
    setForm((current) => {
      const next = emptyForm(settings);
      next.band = current.band;
      next.freq = current.freq;
      next.mode = current.mode;
      next.rstSent = current.rstSent;
      next.rstRcvd = current.rstRcvd;
      return next;
    });
    setEntryOpen(true);
    setFocusToken((token) => token + 1);
  }

  function editQso(qso: Qso) {
    selectionAnchor.current = qso.id;
    setSelectedIds((current) => (current.includes(qso.id) ? current : [qso.id]));
    setEditing(qso);
    setForm(formFromQso(qso));
    setConfirmDelete(false);
    setEntryOpen(true);
  }

  function selectQso(qso: Qso, mods: { toggle: boolean; range: boolean } = { toggle: false, range: false }) {
    if (mods.range && selectionAnchor.current) {
      const ids = filtered.map((item) => item.id);
      const start = ids.indexOf(selectionAnchor.current);
      const end = ids.indexOf(qso.id);
      if (start >= 0 && end >= 0) {
        const [from, to] = start < end ? [start, end] : [end, start];
        setSelectedIds(ids.slice(from, to + 1));
        return;
      }
    }
    if (mods.toggle) {
      setSelectedIds((current) => (current.includes(qso.id) ? current.filter((id) => id !== qso.id) : [...current, qso.id]));
      selectionAnchor.current = qso.id;
      return;
    }
    selectionAnchor.current = qso.id;
    setSelectedIds([qso.id]);
  }

  function cancelEdit() {
    setEditing(null);
    setConfirmDelete(false);
    setEntryOpen(false);
    const next = emptyForm(settings);
    next.band = form.band;
    next.freq = form.freq;
    next.mode = form.mode;
    setForm(next);
  }

  async function removeEditing() {
    if (!editing) return;
    try {
      await deleteQso(editing.id);
    } catch {
      setToast("Could not delete that QSO.");
      return;
    }
    setQsos((current) => current.filter((qso) => qso.id !== editing.id));
    setToast(`Deleted ${editing.call}`);
    cancelEdit();
  }

  async function deleteSelection() {
    const ids = selectedIds.length > 0 ? selectedIds : editing ? [editing.id] : [];
    const chosen = liveQsos.current.filter((qso) => ids.includes(qso.id));
    setConfirmGroupDelete(false);
    if (chosen.length === 0) {
      setToast("Select one or more QSOs first.");
      return;
    }
    try {
      await deleteQsos(chosen.map((qso) => qso.id));
    } catch {
      setToast(chosen.length === 1 ? "Could not delete that QSO." : "Could not delete those QSOs.");
      return;
    }
    const drop = new Set(chosen.map((qso) => qso.id));
    setQsos((current) => current.filter((qso) => !drop.has(qso.id)));
    setSelectedIds([]);
    selectionAnchor.current = null;
    if (editing && drop.has(editing.id)) cancelEdit();
    setToast(chosen.length === 1 ? `Deleted ${chosen[0].call}` : `Deleted ${chosen.length.toLocaleString()} QSOs`);
  }

  async function importFile(file: File) {
    const text = await file.text();
    const parsed = parseLog(text);
    if (parsed.length === 0) {
      setToast(`No QSOs found in ${file.name}.`);
      return;
    }
    const existing = new Set(qsos.map(dupeKey));
    const fresh = parsed.filter((qso) => !existing.has(dupeKey(qso)));
    try {
      await saveQsos(fresh);
    } catch {
      setToast("Could not import that file.");
      return;
    }
    setQsos((current) => sortQsos([...current, ...fresh]));
    if (fresh.length > 0) schedulePush.current(fresh.map((qso) => qso.id));
    const skipped = parsed.length - fresh.length;
    setToast(`Imported ${fresh.length.toLocaleString()} QSOs${skipped ? `, skipped ${skipped.toLocaleString()} duplicates` : ""}.`);
  }

  function exportView(rows: Qso[], kind: "adi" | "adx" = "adi") {
    if (rows.length === 0) {
      setToast("Nothing to export.");
      return;
    }
    const adx = kind === "adx";
    const blob = new Blob([adx ? exportAdix(rows) : exportAdif(rows)], { type: adx ? "application/xml" : "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `SignalDX-${new Date().toISOString().slice(0, 10)}.${adx ? "adx" : "adi"}`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function applyOutcome(outcome: { message: string; changed: Qso[]; lotw?: Partial<Settings["lotw"]> }): Promise<string> {
    if (outcome.lotw) {
      const nextSettings = { ...settingsRef.current, lotw: { ...settingsRef.current.lotw, ...outcome.lotw } };
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      try {
        await saveSettings(nextSettings);
      } catch {
        setToast("Could not save the LoTW download position.");
      }
    }
    if (outcome.changed.length > 0) {
      try {
        await saveQsos(outcome.changed);
      } catch {
        return `${outcome.message} The log could not save those updates.`;
      }
      const byId = new Map(outcome.changed.map((qso) => [qso.id, qso]));
      liveQsos.current = liveQsos.current.map((qso) => byId.get(qso.id) ?? qso);
      setQsos(liveQsos.current);
      if (editing && byId.has(editing.id)) {
        const next = byId.get(editing.id);
        if (next) {
          setEditing(next);
          setForm(formFromQso(next));
        }
      }
    }
    return outcome.message;
  }

  function showLotwProgress(message: string) {
    setToastSticky(true);
    setToast(message);
  }

  async function onService(action: ServiceAction, onProgress?: ServiceProgress): Promise<{ message: string; reply: string }> {
    const lotwUpload = action.service === "lotw" && action.action === "upload";
    if (lotwUpload) showLotwProgress("Uploading to LoTW with Trusted QSL…");
    const progress: ServiceProgress | undefined = lotwUpload || onProgress
      ? (message) => {
        if (lotwUpload) showLotwProgress(message);
        onProgress?.(message);
      }
      : undefined;
    try {
      const outcome = await runOnline(action, settings, qsos, progress);
      const message = await applyOutcome(outcome);
      setToastSticky(false);
      setToast(message);
      return { message, reply: outcome.reply ?? "" };
    } catch (error) {
      setToastSticky(false);
      throw error;
    }
  }

  const queuedPush = useRef(new Set<string>());
  const pushTimers = useRef<{ other: number; lotw: number }>({ other: 0, lotw: 0 });
  const pushRunning = useRef(false);
  const pushAgain = useRef(false);
  const pushLotw = useRef(false);
  const lastLotwMessage = useRef("");
  const closingLotw = useRef(false);

  function unsentLotwCount(): number {
    return liveQsos.current.filter((qso) => qso.lotwSent !== "Y" && qso.call && qso.date && qso.timeOn && qso.band && qso.mode).length;
  }

  function queuedLotwUnsent(): number {
    let count = 0;
    for (const id of queuedPush.current) {
      const qso = liveQsos.current.find((item) => item.id === id);
      if (qso && qso.lotwSent !== "Y" && qso.call && qso.date && qso.timeOn && qso.band && qso.mode) count += 1;
    }
    return count;
  }

  function noteLotwAuto() {
    if (closingLotw.current || settingsRef.current.lotw.uploadMode !== "auto") return;
    const count = queuedLotwUnsent();
    if (count === 0) {
      setLotwAlert(null);
      return;
    }
    setLotwAlert({
      count,
      message: lastLotwMessage.current || "LoTW did not send these contacts automatically.",
    });
  }

  async function sendService(action: ServiceAction, all = false): Promise<boolean> {
    let sent = false;
    for (let batch = 0; batch < 20; batch += 1) {
      const rows = all ? liveQsos.current : liveQsos.current.filter((qso) => queuedPush.current.has(qso.id));
      const lotwUpload = action.service === "lotw" && action.action === "upload";
      if (lotwUpload) showLotwProgress("Uploading to LoTW with Trusted QSL…");
      let outcome;
      try {
        outcome = await runOnline(action, settingsRef.current, rows, lotwUpload ? showLotwProgress : undefined);
      } finally {
        if (lotwUpload) setToastSticky(false);
      }
      const message = await applyOutcome(outcome);
      if (action.service === "lotw" && action.action === "upload") lastLotwMessage.current = message;
      if (outcome.changed.length === 0) {
        if (!/already marked sent|will not try again/i.test(message)) setToast(message);
        return sent || /already marked sent/i.test(message);
      }
      sent = true;
      setToast(message);
      if (!/more are still unsent/i.test(message)) return true;
    }
    return sent;
  }

  async function resendLotw() {
    setLotwResending(true);
    try {
      let remaining = liveQsos.current.filter((qso) => qso.lotwSent !== "Y" && qso.call && qso.date && qso.timeOn && qso.band && qso.mode);
      for (let batch = 0; batch < 20 && remaining.length > 0; batch += 1) {
        showLotwProgress("Uploading to LoTW with Trusted QSL…");
        const outcome = await runOnline({ service: "lotw", action: "upload", resend: true }, settingsRef.current, remaining, showLotwProgress);
        setToastSticky(false);
        lastLotwMessage.current = await applyOutcome(outcome);
        if (outcome.changed.length === 0) break;
        const sent = new Set(outcome.changed.map((qso) => qso.id));
        remaining = remaining.filter((qso) => !sent.has(qso.id));
      }
      const count = unsentLotwCount();
      if (count === 0) {
        setLotwAlert(null);
        return;
      }
      setLotwAlert({
        count,
        message: lastLotwMessage.current || "LoTW still did not accept the upload.",
      });
    } finally {
      setToastSticky(false);
      setLotwResending(false);
    }
  }

  async function flushServices(includeLotw: boolean): Promise<boolean> {
    const current = settingsRef.current;
    let ok = true;
    if (current.eqsl.username.trim() && current.eqsl.password) ok = (await sendService({ service: "eqsl", action: "upload" })) && ok;
    if (current.clublog.token.trim()) ok = (await sendService({ service: "clublog", action: "upload" })) && ok;
    if (current.qslshack.apiKey.trim() && current.qslshack.stationId.trim()) ok = (await sendService({ service: "qslshack", action: "upload" })) && ok;
    if (current.qrz.apiKey.trim()) ok = (await sendService({ service: "qrz", action: "upload" })) && ok;
    if (includeLotw) ok = (await sendService({ service: "lotw", action: "upload" })) && ok;
    const lotwAuto = current.lotw.uploadMode === "auto";
    for (const id of [...queuedPush.current]) {
      const qso = liveQsos.current.find((item) => item.id === id);
      if (!qso) {
        queuedPush.current.delete(id);
        continue;
      }
      const eqslDone = !(current.eqsl.username.trim() && current.eqsl.password) || qso.eqslSent === "Y";
      const clubDone = !current.clublog.token.trim() || qso.clublogSent === "Y";
      const shackDone = !(current.qslshack.apiKey.trim() && current.qslshack.stationId.trim()) || qso.qslshackSent === "Y";
      const qrzDone = !current.qrz.apiKey.trim() || qso.qrzSent === "Y";
      const lotwDone = includeLotw ? qso.lotwSent === "Y" : !lotwAuto || qso.lotwSent === "Y";
      if (eqslDone && clubDone && shackDone && qrzDone && lotwDone) queuedPush.current.delete(id);
    }
    return ok;
  }

  async function runPush(): Promise<boolean> {
    if (pushRunning.current) {
      pushAgain.current = true;
      return true;
    }
    pushRunning.current = true;
    let ok = true;
    try {
      do {
        pushAgain.current = false;
        const includeLotw = pushLotw.current;
        pushLotw.current = false;
        ok = (await flushServices(includeLotw)) && ok;
        if (includeLotw) noteLotwAuto();
      } while (pushAgain.current);
    } finally {
      pushRunning.current = false;
    }
    return ok;
  }

  schedulePush.current = (ids: string[]) => {
    if (!UPLOADS_ENABLED) return;
    for (const id of ids) queuedPush.current.add(id);
    window.clearTimeout(pushTimers.current.other);
    pushTimers.current.other = window.setTimeout(() => void runPush(), 4000);
    if (settingsRef.current.lotw.uploadMode === "auto") {
      window.clearTimeout(pushTimers.current.lotw);
      pushTimers.current.lotw = window.setTimeout(() => {
        pushLotw.current = true;
        void runPush();
      }, 45000);
    }
  };
  uploadAllLotw.current = () => sendService({ service: "lotw", action: "upload" }, true);
  flushPush.current = async (includeLotw: boolean) => {
    window.clearTimeout(pushTimers.current.other);
    window.clearTimeout(pushTimers.current.lotw);
    if (includeLotw) pushLotw.current = true;
    return runPush();
  };

  useEffect(() => {
    const bridge = window.signalDx;
    if (!bridge?.onCloseCheck || !bridge.onCloseUpload) return;
    const offCheck = bridge.onCloseCheck(async () => {
      flushLayout();
      if (!UPLOADS_ENABLED) return { manual: true, unsent: 0 };
      const manual = settingsRef.current.lotw.uploadMode !== "auto";
      closingLotw.current = true;
      try {
        await flushPush.current(!manual);
      } finally {
        closingLotw.current = false;
      }
      return { manual, unsent: unsentLotwCount() };
    });
    const offUpload = bridge.onCloseUpload(async () => {
      if (!UPLOADS_ENABLED) return { ok: true };
      return { ok: await uploadAllLotw.current() };
    });
    return () => {
      offCheck?.();
      offUpload?.();
    };
  }, []);

  async function lookupSelected() {
    const ids = selectedIds.length > 0 ? selectedIds : editing ? [editing.id] : [];
    const chosen = liveQsos.current.filter((qso) => ids.includes(qso.id));
    if (chosen.length === 0) {
      setToast("Select one or more QSOs first. Ctrl+click or Shift+click selects a group.");
      return;
    }
    const account = settingsRef.current.qrz;
    if (!account.username.trim() || !account.password) {
      setSettingsTab("qrz");
      setSettingsOpen(true);
      setToast("Enter your QRZ username and password on the QRZ tab.");
      return;
    }
    const calls = [...new Set(chosen.map((qso) => operatorCall(qso.call)).filter(Boolean))];
    setQrzBusy(true);
    const result = await postService("/api/services/qrz/lookup", {
      username: account.username.trim(),
      password: account.password,
      calls,
    });
    setQrzBusy(false);
    const records = result.records ?? [];
    if (records.length === 0) {
      setToast(result.message);
      return;
    }
    const byCall = new Map(records.map((record) => [record.call.toUpperCase(), record]));
    const now = Date.now();
    const changed: Qso[] = [];
    const nextRows = liveQsos.current.map((qso) => {
      if (!ids.includes(qso.id)) return qso;
      const info = byCall.get(operatorCall(qso.call));
      if (!info) return qso;
      const updated = applyQrzRecord(qso, info, now);
      changed.push(updated);
      return updated;
    });
    if (changed.length === 0) {
      setToast(result.message);
      return;
    }
    try {
      await saveQsos(changed);
    } catch {
      setToast("QRZ returned the details, but the log could not save them.");
      return;
    }
    liveQsos.current = nextRows;
    setQsos(nextRows);
    const openId = editing?.id;
    const open = changed.find((qso) => qso.id === openId);
    if (open) {
      setEditing(open);
      setForm(formFromQso(open));
    }
    setToast(`Updated ${changed.length.toLocaleString()} QSOs. ${result.message}`);
  }

  async function resendSelectedLotw() {
    const ids = selectedIds.length > 0 ? selectedIds : editing ? [editing.id] : [];
    const chosen = liveQsos.current.filter((qso) => ids.includes(qso.id));
    if (chosen.length === 0) {
      setToast("Select one or more QSOs first. Ctrl+click or Shift+click selects a group.");
      return;
    }
    if (!UPLOADS_ENABLED) {
      setToast("Uploads are off while Signal DX Logbook is in development. Nothing was sent.");
      return;
    }
    const ready = chosen.filter((qso) => qso.call && qso.date && qso.timeOn && qso.band && qso.mode);
    if (ready.length === 0) {
      setToast("Those QSOs need a call, date, time, band, and mode before LoTW can take them.");
      return;
    }
    showLotwProgress(ready.length === 1 ? `Sending ${ready[0].call} to LoTW…` : `Sending ${ready.length.toLocaleString()} QSOs to LoTW…`);
    let remaining = ready;
    let message = "";
    try {
      for (let batch = 0; batch < 20 && remaining.length > 0; batch += 1) {
        const outcome = await runOnline({ service: "lotw", action: "upload", resend: true }, settingsRef.current, remaining, showLotwProgress);
        setToastSticky(false);
        message = await applyOutcome(outcome);
        if (outcome.changed.length === 0) break;
        const sent = new Set(outcome.changed.map((qso) => qso.id));
        remaining = remaining.filter((qso) => !sent.has(qso.id));
        if (!/still waiting/i.test(message)) break;
      }
    } finally {
      setToastSticky(false);
    }
    const skipped = chosen.length - ready.length;
    setToast(skipped > 0 ? `${message} ${skipped.toLocaleString()} selected ${skipped === 1 ? "QSO was" : "QSOs were"} missing a call, date, time, band, or mode.` : message);
  }

  async function sendSelectedQslShack() {
    const ids = selectedIds.length > 0 ? selectedIds : editing ? [editing.id] : [];
    const chosen = liveQsos.current.filter((qso) => ids.includes(qso.id));
    if (chosen.length === 0) {
      setToast("Select one or more QSOs first. Ctrl+click or Shift+click selects a group.");
      return;
    }
    if (!UPLOADS_ENABLED) {
      setToast("Uploads are off while Signal DX Logbook is in development. Nothing was sent.");
      return;
    }
    const ready = chosen.filter((qso) => qso.call && qso.date && qso.timeOn && qso.band && qso.mode);
    if (ready.length === 0) {
      setToast("Those QSOs need a call, date, time, band, and mode before QSL Shack can take them.");
      return;
    }
    setToast(ready.length === 1 ? `Sending ${ready[0].call} to QSL Shack…` : `Sending ${ready.length.toLocaleString()} QSOs to QSL Shack…`);
    let remaining = ready;
    let message = "";
    for (let batch = 0; batch < 20 && remaining.length > 0; batch += 1) {
      const outcome = await runOnline({ service: "qslshack", action: "upload", selected: true }, settingsRef.current, remaining);
      message = await applyOutcome(outcome);
      if (outcome.changed.length === 0) break;
      const sent = new Set(outcome.changed.map((qso) => qso.id));
      remaining = remaining.filter((qso) => !sent.has(qso.id));
      if (!/more are still unsent/i.test(message)) break;
    }
    const skipped = chosen.length - ready.length;
    setToast(skipped > 0 ? `${message} ${skipped.toLocaleString()} selected ${skipped === 1 ? "QSO was" : "QSOs were"} missing a call, date, time, band, or mode.` : message);
  }

  commands.current = (command: string) => {
    if (command === "howto") {
      void window.signalDx?.updates("open-howto");
      return;
    }
    if (command === "about") {
      setAboutOpen(true);
      void window.signalDx?.updates("get").then((status) => {
        if (status?.ok) setUpdateInfo(status);
      });
      return;
    }
    if (command === "add-qso") {
      openAdd();
      return;
    }
    if (command === "qrz-lookup") {
      void lookupSelected();
      return;
    }
    if (command === "lotw-selected") {
      void resendSelectedLotw();
      return;
    }
    if (command === "qslshack-selected") {
      void sendSelectedQslShack();
      return;
    }
    if (command === "logs") {
      setLogsOpen(true);
      setSettingsOpen(false);
      return;
    }
    if (command === "import") {
      importRef.current?.click();
      return;
    }
    if (command === "export" || command === "export-adix") {
      exportView(filtered.length === qsos.length ? qsos : filtered, command === "export-adix" ? "adx" : "adi");
      return;
    }
    if (command === "export-cabrillo") {
      setCabrilloOpen(true);
      return;
    }
    if (command === "awards") {
      setAwardsOpen((open) => !open);
      return;
    }
    if (command.startsWith("settings:")) {
      const tab = command.slice("settings:".length);
      if (tab === "station" || tab === "lotw" || tab === "eqsl" || tab === "clublog" || tab === "qslshack" || tab === "qrz" || tab === "connect") {
        setSettingsTab(tab);
        setSettingsOpen(true);
        setLogsOpen(false);
      }
      return;
    }
    if (command === "db:check" || command === "db:compact" || command === "db:backup" || command === "db:restore" || command === "db:dedupe") {
      const action = command.slice(3) as DatabaseTool;
      void databaseTool(action)
        .then((result) => {
          if (result.snapshot) applySnapshot(result.snapshot, action === "restore");
          if (result.message) setToast(result.message);
        })
        .catch((error: unknown) => setToast(error instanceof Error ? error.message : "That database tool failed."));
    }
  };

  async function clearLog() {
    await clearQsos();
    setQsos([]);
    setEditing(null);
    setForm(emptyForm(settings));
    setSettingsOpen(false);
    setToast("Log cleared.");
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div className="brand-copy">
            <div className="brand-name">Signal DX</div>
            <div className="brand-sub">Logbook</div>
          </div>
        </div>
        <Clock />
        <button type="button" className="station" onClick={() => setSettingsOpen(true)}>
          <strong>{settings.myCall || "Set call"}</strong>
          <span>{settings.myGrid || "No grid"}</span>
        </button>
        <nav className="top-actions">
          <button type="button" className={awardsOpen ? "ghost on" : "ghost"} onClick={() => setAwardsOpen((open) => !open)}>
            Awards
          </button>
          <label className="ghost file-button">
            Import
            <input
              ref={importRef}
              type="file"
              accept=".adi,.adif,.adx,.xml,.txt"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importFile(file);
                event.target.value = "";
              }}
            />
          </label>
          <div className="menu-wrap" ref={exportRef}>
            <button type="button" className={exportOpen ? "ghost on" : "ghost"} onClick={() => setExportOpen((open) => !open)}>
              Export
            </button>
            {exportOpen ? (
              <div className="menu-pop">
                <button type="button" onClick={() => { setExportOpen(false); exportView(filtered.length === qsos.length ? qsos : filtered, "adi"); }}>
                  ADIF
                </button>
                <button type="button" onClick={() => { setExportOpen(false); exportView(filtered.length === qsos.length ? qsos : filtered, "adx"); }}>
                  ADIX
                </button>
                <button type="button" onClick={() => { setExportOpen(false); setCabrilloOpen(true); }}>
                  Cabrillo v3.0
                </button>
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className="ghost"
            disabled={qrzBusy}
            title="Look up the selected QSOs on QRZ and fill name, city, state, grid, country, zones, and IOTA. Ctrl+click or Shift+click selects a group."
            onClick={() => void lookupSelected()}
          >
            QRZ
          </button>
          {updateInfo.updateAvailable && updateInfo.version ? (
            <button
              type="button"
              className="update-badge"
              disabled={updateInfo.downloading}
              title="A newer version of Signal DX Logbook is available. Click to download and install."
              onClick={() => {
                void window.signalDx?.updates("install").then((next) => {
                  if (next) setUpdateInfo(next);
                });
              }}
            >
              Update {updateInfo.version}
            </button>
          ) : null}
          <button type="button" className="ghost" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
        </nav>
      </header>

      {!settings.myCall ? (
        <button type="button" className="setup-banner" onClick={() => setSettingsOpen(true)}>
          Add your callsign and Maidenhead grid to get beam headings and distances.
        </button>
      ) : null}

      <div className="workspace">
        {activeLog ? (
          <LogPicker
            logs={logs}
            active={activeLog}
            onOpen={async (id) => {
              try {
                applySnapshot(await openLog(id), true);
              } catch (error) {
                setToast(error instanceof Error ? error.message : "Could not open that database.");
              }
            }}
            onBackup={() => {
              void databaseTool("backup")
                .then((result) => {
                  if (result.message) setToast(result.message);
                })
                .catch((error: unknown) => setToast(error instanceof Error ? error.message : "Backup failed."));
            }}
            onBackupFolder={() => {
              void chooseBackupFolder()
                .then((status) => {
                  if (status.message) setToast(status.message);
                })
                .catch((error: unknown) => setToast(error instanceof Error ? error.message : "Could not choose that folder."));
            }}
            onRestore={() => {
              void databaseTool("restore")
                .then((result) => {
                  if (result.snapshot) applySnapshot(result.snapshot, true);
                  if (result.message) setToast(result.message);
                })
                .catch((error: unknown) => setToast(error instanceof Error ? error.message : "Restore failed."));
            }}
            onManage={() => setLogsOpen(true)}
            onRename={async (id, name) => {
              try {
                applySnapshot(await renameLog(id, name), false);
              } catch (error) {
                setToast(error instanceof Error ? error.message : "Could not rename that logbook.");
              }
            }}
          />
        ) : null}
        <LogTable
          qsos={filtered}
          total={qsos.length}
          query={query}
          band={bandFilter}
          mode={modeFilter}
          selectedIds={selectedIds}
          activeCall={form.call}
          bands={[...BANDS]}
          modes={[...MODES]}
          onQuery={setQuery}
          onBand={setBandFilter}
          onMode={setModeFilter}
          onSelect={selectQso}
          onEdit={editQso}
          onLookup={() => void lookupSelected()}
          onLotw={() => void resendSelectedLotw()}
          onQslShack={() => void sendSelectedQslShack()}
          onDelete={() => {
            if (selectedIds.length === 0 && !editing) {
              setToast("Select one or more QSOs first.");
              return;
            }
            setConfirmGroupDelete(true);
          }}
          onClear={() => {
            setSelectedIds([]);
            selectionAnchor.current = null;
          }}
          onAdd={openAdd}
          countryCount={countriesIn(filtered)}
          countryTotal={awards.dxccWorked}
        />
        {awardsOpen ? <AwardsPanel summary={awards} onClose={() => setAwardsOpen(false)} /> : null}
      </div>

      <footer className="statusbar">
        <span>{loaded ? `${qsos.length.toLocaleString()} QSOs` : "Loading log"}</span>
        <span>{awards.dxccWorked} DXCC</span>
        <span>{awards.wasWorked}/50 WAS</span>
        <span className={updateInfo.updateAvailable ? "grow update-note" : "grow"}>
          {updateInfo.updateAvailable
            ? updateInfo.downloading && updateInfo.status
              ? updateInfo.status
              : `Update available: Signal DX Logbook ${updateInfo.version} (click Update or Help → About)`
            : ""}
        </span>
        <span>
          {inbound.listening
            ? inbound.program
              ? `${inbound.program} can log contacts here`
              : `Other programs on this computer can use the open log`
            : activeLog
              ? `${activeLog.name} is a database file on this computer.`
              : "Opening the log database."}
        </span>
      </footer>

      {aboutOpen ? (
        <AboutDialog
          info={updateInfo}
          onClose={() => setAboutOpen(false)}
          onCheck={async () => {
            const next = await window.signalDx?.updates("check");
            if (next) setUpdateInfo(next);
          }}
          onInstall={async () => {
            const next = await window.signalDx?.updates("install");
            if (next) setUpdateInfo(next);
          }}
          onStartup={async (checkOnStartup) => {
            const next = await window.signalDx?.updates("set", { checkOnStartup });
            if (next) setUpdateInfo(next);
          }}
          onNotes={() => void window.signalDx?.updates("open-release")}
          onReadme={() => void window.signalDx?.updates("open-readme")}
          onHowto={() => void window.signalDx?.updates("open-howto")}
          onReleases={() => void window.signalDx?.updates("open-releases")}
          onWebsite={() => void window.signalDx?.updates("open-website")}
        />
      ) : null}
      {entryOpen ? (
        <div className="overlay" role="presentation" onMouseDown={cancelEdit}>
          <div
            className="dialog entry-dialog"
            role="dialog"
            aria-labelledby="entry-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="dialog-head">
              <h2 id="entry-title">{editing ? `Edit ${editing.call}` : "Add QSO"}</h2>
              <button type="button" className="text-button" onClick={cancelEdit}>
                Close
              </button>
            </div>
            <EntryForm
              form={form}
              editing={editing !== null}
              status={status}
              myGrid={form.myGrid || settings.myGrid}
              focusToken={focusToken}
              confirmDelete={confirmDelete}
              onChange={(patch) => setForm((current) => reduceForm(current, patch))}
              onSubmit={() => void logCurrent()}
              onCancel={cancelEdit}
              onDelete={() => void removeEditing()}
              onAskDelete={() => setConfirmDelete(true)}
              onCancelDelete={() => setConfirmDelete(false)}
            />
          </div>
        </div>
      ) : null}
      {logsOpen && activeLog ? (
        <LogsDialog
          logs={logs}
          activeId={activeLog.id}
          folder={logFolder}
          onOpen={async (id) => {
            if (id === activeLog.id) return;
            applySnapshot(await openLog(id), true);
          }}
          onCreate={async (name) => applySnapshot(await createLog(name), false)}
          onRename={async (id, name) => applySnapshot(await renameLog(id, name), false)}
          onRemove={async (id) => applySnapshot(await removeLog(id), true)}
          onTool={async (action: DatabaseTool) => {
            const result = await databaseTool(action);
            if (result.snapshot) applySnapshot(result.snapshot, action === "restore");
            return result.message;
          }}
          onRestoreAuto={async (file) => {
            applySnapshot(await restoreAutoBackup(file), true);
          }}
          onClose={() => setLogsOpen(false)}
        />
      ) : null}
      {cabrilloOpen ? (
        <CabrilloDialog
          settings={settings}
          qsos={filtered.length === qsos.length ? qsos : filtered}
          onClose={() => setCabrilloOpen(false)}
          onSave={(cabrillo) => void updateSettings({ ...settingsRef.current, cabrillo })}
        />
      ) : null}
      {settingsOpen ? (
        <SettingsDialog
          settings={settings}
          qsoCount={qsos.length}
          unsent={{
            lotw: qsos.filter((qso) => qso.lotwSent !== "Y").length,
            eqsl: qsos.filter((qso) => qso.eqslSent !== "Y").length,
            clublog: qsos.filter((qso) => qso.clublogSent !== "Y").length,
            qslshack: qsos.filter((qso) => qso.qslshackSent !== "Y").length,
            qrz: qsos.filter((qso) => qso.qrzSent !== "Y").length,
          }}
          onChange={updateSettings}
          onClose={() => setSettingsOpen(false)}
          onClear={() => void clearLog()}
          onAction={onService}
          initialTab={settingsTab}
          inbound={inbound}
          onInbound={changeInbound}
        />
      ) : null}
      {lotwAlert ? (
        <div className="overlay" role="presentation">
          <div className="dialog delete-confirm" role="dialog" aria-labelledby="lotw-alert-title" aria-describedby="lotw-alert-detail">
            <div className="dialog-head">
              <h2 id="lotw-alert-title">LoTW did not send</h2>
            </div>
            <p className="plain" id="lotw-alert-detail">
              {lotwAlert.count.toLocaleString()} {lotwAlert.count === 1 ? "contact was" : "contacts were"} not sent to LoTW automatically. {lotwAlert.message}
            </p>
            <div className="delete-confirm-actions">
              <button type="button" className="ghost" disabled={lotwResending} onClick={() => setLotwAlert(null)}>Close</button>
              <button type="button" disabled={lotwResending} onClick={() => void resendLotw()}>{lotwResending ? "Sending…" : "Send now"}</button>
            </div>
          </div>
        </div>
      ) : null}
      {confirmGroupDelete ? (
        <div className="overlay" role="presentation" onMouseDown={() => setConfirmGroupDelete(false)}>
          <div className="dialog delete-confirm" role="dialog" aria-labelledby="delete-qso-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="dialog-head">
              <h2 id="delete-qso-title">{selectedIds.length > 1 ? `Delete ${selectedIds.length.toLocaleString()} QSOs?` : "Delete this QSO?"}</h2>
            </div>
            <p className="plain">This removes {selectedIds.length > 1 ? "them" : "it"} from the open logbook.</p>
            <div className="delete-confirm-actions">
              <button type="button" className="ghost" onClick={() => setConfirmGroupDelete(false)}>Cancel</button>
              <button type="button" className="danger-button" onClick={() => void deleteSelection()}>Delete</button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <div className="toast">{toast}</div> : null}
      {dragOver ? <div className="drop-overlay">Drop an ADIF or ADIX file to import</div> : null}
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return (
    <div className="clock" aria-label="Current UTC">
      <span>{date.toUpperCase()}</span>
      <strong>{time}</strong>
      <em>UTC</em>
    </div>
  );
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 36 36" aria-hidden="true">
      <rect width="36" height="36" rx="6" fill="#0b1220" />
      <circle cx="18" cy="18" r="3" fill="#3fc0e0" />
      <path d="M10 18A8 8 0 0 1 18 10A8 8 0 0 1 26 18" fill="none" stroke="#3fc0e0" strokeWidth="1.8" />
      <path d="M6 18A12 12 0 0 1 18 6A12 12 0 0 1 30 18" fill="none" stroke="#1a6f86" strokeWidth="1.8" />
    </svg>
  );
}

function inboundFrom(status: InboundStatus) {
  const receivePort = status.receivePort ?? status.udpPort ?? status.port ?? 2333;
  const httpPort = status.httpPort ?? 7701;
  return {
    enabled: status.receiveEnabled !== false && status.enabled !== false,
    receiveEnabled: status.receiveEnabled !== false && status.enabled !== false,
    receivePort,
    sendEnabled: status.sendEnabled !== false,
    sendAddress: status.sendAddress || "127.0.0.1",
    sendPort: status.sendPort ?? 2331,
    port: receivePort,
    udpPort: receivePort,
    httpPort,
    host: status.host || "127.0.0.1",
    listening: Boolean(status.listening),
    udpListening: Boolean(status.udpListening),
    httpListening: Boolean(status.httpListening),
    error: status.error ?? "",
    program: status.program ?? "",
  };
}

async function changeInbound(next: {
  receiveEnabled: boolean;
  receivePort: number;
  sendEnabled: boolean;
  sendAddress: string;
  sendPort: number;
  httpPort: number;
}) {
  const status = await window.signalDx?.inbound("set", next);
  if (!status) return "Connections run inside the desktop app.";
  if (!status.ok) return status.message || "Could not change the connection.";
  if (status.error) return status.error;
  return "";
}

function sortQsos(rows: Qso[]): Qso[] {
  return [...rows].sort((a, b) => `${b.date}T${b.timeOn}`.localeCompare(`${a.date}T${a.timeOn}`) || b.createdAt - a.createdAt);
}

import { useEffect, useRef, useState, type ReactNode } from "react";
import { allEntities, entityByName } from "../dxcc.ts";
import { gridToLatLon } from "../grid.ts";
import { CA_PROVINCES, US_STATES, normalizeState } from "../places.ts";
import { postService } from "../services/client.ts";
import type { ServiceAction } from "../services/run.ts";
import type { Settings } from "../types.ts";

export type SettingsTab = "station" | "lotw" | "eqsl" | "clublog" | "qslshack" | "qrz" | "connect";

type Tab = SettingsTab;

const COUNTRIES = [...allEntities()].sort((a, b) => a.name.localeCompare(b.name));

type InboundView = {
  enabled: boolean;
  receiveEnabled: boolean;
  receivePort: number;
  sendEnabled: boolean;
  sendAddress: string;
  sendPort: number;
  udpPort: number;
  httpPort: number;
  host: string;
  listening: boolean;
  udpListening: boolean;
  httpListening: boolean;
  error: string;
  program: string;
};

const TABS: { id: Tab; label: string }[] = [
  { id: "station", label: "Station" },
  { id: "lotw", label: "LoTW" },
  { id: "eqsl", label: "eQSL" },
  { id: "clublog", label: "Club Log" },
  { id: "qslshack", label: "QSL Shack" },
  { id: "qrz", label: "QRZ" },
  { id: "connect", label: "Connect" },
];

export function SettingsDialog({
  settings,
  qsoCount,
  unsent,
  onChange,
  onClose,
  onClear,
  onAction,
  initialTab = "station",
  inbound,
  onInbound,
}: {
  settings: Settings;
  qsoCount: number;
  unsent: { lotw: number; eqsl: number; clublog: number; qslshack: number; qrz: number };
  onChange: (settings: Settings) => void;
  onClose: () => void;
  onClear: () => void;
  onAction: (action: ServiceAction, onProgress?: (message: string) => void) => Promise<{ message: string; reply: string }>;
  initialTab?: Tab;
  inbound: InboundView;
  onInbound: (next: {
    receiveEnabled: boolean;
    receivePort: number;
    sendEnabled: boolean;
    sendAddress: string;
    sendPort: number;
    httpPort: number;
  }) => Promise<string>;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [phrase, setPhrase] = useState("");
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState("");
  const [lotwLog, setLotwLog] = useState("");
  const lotwLogRef = useRef<HTMLPreElement>(null);
  const gridOk = !settings.myGrid || gridToLatLon(settings.myGrid) !== null;
  const stateValue = normalizeState(settings.myState);
  const knownStates = new Set([...US_STATES, ...CA_PROVINCES].map((item) => item.code));
  const countryMatch = entityByName(settings.myCountry);
  const countryValue = countryMatch?.name ?? settings.myCountry;

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  const title = TABS.find((item) => item.id === tab)?.label ?? "Settings";

  function patch(partial: Partial<Settings>) {
    onChange({ ...settings, ...partial });
  }

  useEffect(() => {
    const pane = lotwLogRef.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [lotwLog]);

  async function run(action: ServiceAction) {
    setBusy(`${action.service}-${action.action}`);
    setProgress(action.service === "lotw" && action.action === "upload"
      ? "Uploading to LoTW with Trusted QSL…"
      : "Working…");
    setResult("");
    try {
      const report = await onAction(action, setProgress);
      setResult(report.message);
      if (action.service === "lotw") {
        const stamp = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
        const detail = report.reply && !report.message.includes(report.reply) ? `${report.message}\n${report.reply}` : report.message;
        setLotwLog((current) => `${current}${current ? "\n\n" : ""}${stamp}\n${detail}`);
      }
    } catch {
      setResult("That request failed.");
    } finally {
      setBusy("");
      setProgress("");
    }
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-head">
          <h2 id="settings-title">{title}</h2>
          <button type="button" className="text-button" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="service-tabs" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? "ghost on" : "ghost"}
              onClick={() => {
                setTab(item.id);
                setResult("");
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "station" ? (
          <>
            <p className="plain">Your call and grid are used for beam headings. They stay on this computer with the log.</p>
            <div className="settings-grid">
              <label>
                My call
                <input value={settings.myCall} onChange={(event) => patch({ myCall: event.target.value.toUpperCase() })} />
              </label>
              <label>
                My grid
                <input value={settings.myGrid} onChange={(event) => patch({ myGrid: event.target.value.toUpperCase() })} placeholder="FN31pr" />
              </label>
              <label>
                Name
                <input value={settings.myName} onChange={(event) => patch({ myName: event.target.value })} />
              </label>
              <label>
                State
                <DarkSelect
                  value={stateValue}
                  placeholder="Select a state"
                  groups={[
                    ...(stateValue && !knownStates.has(stateValue) ? [{ options: [{ value: stateValue, label: stateValue }] }] : []),
                    { label: "United States", options: US_STATES.map((item) => ({ value: item.code, label: `${item.code} — ${item.name}` })) },
                    { label: "Canada", options: CA_PROVINCES.map((item) => ({ value: item.code, label: `${item.code} — ${item.name}` })) },
                  ]}
                  onChange={(myState) => patch({ myState })}
                />
              </label>
              <label className="wide">
                Country
                <DarkSelect
                  value={countryValue}
                  placeholder="Select a country"
                  groups={[
                    ...(countryValue && !countryMatch ? [{ options: [{ value: countryValue, label: countryValue }] }] : []),
                    { options: COUNTRIES.map((entity) => ({ value: entity.name, label: entity.name })) },
                  ]}
                  onChange={(myCountry) => patch({ myCountry })}
                />
              </label>
              <label>
                Default power
                <input value={settings.txPower} onChange={(event) => patch({ txPower: event.target.value })} placeholder="100" />
              </label>
              <label className="wide">
                Radio
                <input value={settings.myRig} onChange={(event) => patch({ myRig: event.target.value })} placeholder="IC-7300" />
              </label>
              <label className="wide">
                Antenna
                <input value={settings.myAntenna} onChange={(event) => patch({ myAntenna: event.target.value })} placeholder="EFHW, 40 ft" />
              </label>
            </div>
            <p className="plain note">New QSOs record this radio and antenna. Change them on a contact from Details.</p>
            {!gridOk ? <p className="warn">Use a Maidenhead grid such as EN35 or FN31pr.</p> : null}
            <div className="danger-zone">
              <div>
                <strong>Clear log</strong>
                <p>Removes all {qsoCount.toLocaleString()} QSOs from this log file. The other logs stay. Export ADIF first if you want a copy.</p>
              </div>
              <div className="clear-row">
                <input value={phrase} onChange={(event) => setPhrase(event.target.value)} placeholder="Type DELETE" />
                <button type="button" className="danger-button" disabled={phrase !== "DELETE"} onClick={onClear}>
                  Clear
                </button>
              </div>
            </div>
          </>
        ) : null}

        {tab === "connect" ? (
          <ConnectPanel inbound={inbound} onInbound={onInbound} />
        ) : null}

        {tab === "lotw" ? (
          <>
          <ServicePanel
            copy="Uploads use Trusted QSL on this computer. Downloads use your LoTW website login. A send waits until LoTW lists the contact, so the log is marked sent only after the upload is complete."
            unsent={unsent.lotw}
            busy={busy}
            progress={progress}
            result={result}
            fields={
              <>
                <label>
                  Username
                  <input value={settings.lotw.username} autoComplete="off" onChange={(event) => patch({ lotw: { ...settings.lotw, username: event.target.value } })} />
                </label>
                <label>
                  Password
                  <input type="password" value={settings.lotw.password} autoComplete="off" onChange={(event) => patch({ lotw: { ...settings.lotw, password: event.target.value } })} />
                </label>
                <label>
                  Station call
                  <input value={settings.lotw.ownCall} onChange={(event) => patch({ lotw: { ...settings.lotw, ownCall: event.target.value.toUpperCase() } })} placeholder={settings.myCall || "Uses my call"} />
                </label>
                <TqslLocation settings={settings} patch={patch} />
                <fieldset className="upload-choice">
                  <legend>After a QSO is logged</legend>
                  <label className="check-line">
                    <input
                      type="radio"
                      name="lotw-upload-mode"
                      checked={settings.lotw.uploadMode !== "auto"}
                      onChange={() => patch({ lotw: { ...settings.lotw, uploadMode: "manual" } })}
                    />
                    Upload to LoTW manually. Signal DX Logbook asks before closing if contacts are not marked sent.
                  </label>
                  <label className="check-line">
                    <input
                      type="radio"
                      name="lotw-upload-mode"
                      checked={settings.lotw.uploadMode === "auto"}
                      onChange={() => patch({ lotw: { ...settings.lotw, uploadMode: "auto" } })}
                    />
                    Upload to LoTW automatically after a contact is logged. If that upload does not go out, a warning offers to send it again.
                  </label>
                </fieldset>
              </>
            }
            note={`Confirmations cursor: ${settings.lotw.lastQsl || "none yet"}. Accepted uploads cursor: ${settings.lotw.lastQsoRx || "none yet"}.`}
            actions={
              <LotwActions busy={busy.startsWith("lotw")} onRun={(action, full) => void run({ service: "lotw", action, full })} />
            }
          />
          <div className="lotw-replies">
            <p>LoTW replies</p>
            <pre ref={lotwLogRef}>{lotwLog || "Replies from LoTW and Trusted QSL appear here."}</pre>
          </div>
          </>
        ) : null}

        {tab === "eqsl" ? (
          <ServicePanel
            copy="A logged contact can be sent to eQSL. Download inbox marks cards other stations have posted for you."
            unsent={unsent.eqsl}
            busy={busy}
            result={result}
            fields={
              <>
                <label>
                  Username
                  <input value={settings.eqsl.username} autoComplete="off" onChange={(event) => patch({ eqsl: { ...settings.eqsl, username: event.target.value } })} />
                </label>
                <label>
                  Password
                  <input type="password" value={settings.eqsl.password} autoComplete="off" onChange={(event) => patch({ eqsl: { ...settings.eqsl, password: event.target.value } })} />
                </label>
                <label className="wide">
                  QTH nickname
                  <input value={settings.eqsl.qthNickname} onChange={(event) => patch({ eqsl: { ...settings.eqsl, qthNickname: event.target.value } })} />
                </label>
              </>
            }
            actions={
              <>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "eqsl", action: "test" })}>Test account</button>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "eqsl", action: "upload" })}>Upload unsent</button>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "eqsl", action: "inbox" })}>Download inbox</button>
              </>
            }
          />
        ) : null}

        {tab === "clublog" ? (
          <ServicePanel
            copy="A logged contact is sent with an API token. In Club Log open Settings, then API, and create a token. Paste it here. It starts with cl_. The website password is not used. The callsign has to be on that Club Log account."
            unsent={unsent.clublog}
            busy={busy}
            result={result}
            fields={
              <>
                <label className="wide">
                  API token
                  <input type="password" value={settings.clublog.token} autoComplete="off" spellCheck={false} onChange={(event) => patch({ clublog: { ...settings.clublog, token: event.target.value.trim() } })} />
                </label>
                <label>
                  Callsign
                  <input value={settings.clublog.callsign} onChange={(event) => patch({ clublog: { ...settings.clublog, callsign: event.target.value.toUpperCase() } })} placeholder={settings.myCall || "Uses my call"} />
                </label>
              </>
            }
            actions={
              <>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "clublog", action: "test" })}>Test account</button>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "clublog", action: "upload" })}>Upload unsent</button>
              </>
            }
          />
        ) : null}

        {tab === "qslshack" ? (
          <ServicePanel
            copy="QSL Shack is its own send option. A logged contact can be sent to one QSL Shack logbook, and selected contacts can be sent from the log. In QSL Shack open Logbook Settings, then Logging Software, and make a key. Paste the key and the Station ID shown beside that logbook. The key is shown only once."
            note="If QSL Shack also sends these contacts to QRZ, leave QRZ upload off here. QRZ refuses the second copy."
            unsent={unsent.qslshack}
            busy={busy}
            result={result}
            fields={
              <>
                <label className="wide">
                  API key
                  <input type="password" value={settings.qslshack.apiKey} autoComplete="off" spellCheck={false} onChange={(event) => patch({ qslshack: { ...settings.qslshack, apiKey: event.target.value.trim() } })} />
                </label>
                <label>
                  Station ID
                  <input value={settings.qslshack.stationId} inputMode="numeric" onChange={(event) => patch({ qslshack: { ...settings.qslshack, stationId: event.target.value.replace(/\D/g, "") } })} />
                </label>
              </>
            }
            actions={
              <>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "qslshack", action: "test" })}>Test account</button>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "qslshack", action: "upload" })}>Upload unsent</button>
              </>
            }
          />
        ) : null}

        {tab === "qrz" ? (
          <ServicePanel
            copy="Callsign lookup uses your QRZ username and password and fills name, city, state, grid, country, zones, and IOTA. The logbook API key is used when a contact is sent to QRZ."
            unsent={unsent.qrz}
            busy={busy}
            result={result}
            fields={
              <>
                <label>
                  QRZ username
                  <input value={settings.qrz.username} autoComplete="off" onChange={(event) => patch({ qrz: { ...settings.qrz, username: event.target.value } })} />
                </label>
                <label>
                  QRZ password
                  <input type="password" value={settings.qrz.password} autoComplete="off" onChange={(event) => patch({ qrz: { ...settings.qrz, password: event.target.value } })} />
                </label>
                <label className="wide">
                  Logbook API key
                  <input type="password" value={settings.qrz.apiKey} autoComplete="off" onChange={(event) => patch({ qrz: { ...settings.qrz, apiKey: event.target.value } })} />
                </label>
                <label>
                  Station call
                  <input value={settings.qrz.stationCall} onChange={(event) => patch({ qrz: { ...settings.qrz, stationCall: event.target.value.toUpperCase() } })} placeholder={settings.myCall || "Uses my call"} />
                </label>
              </>
            }
            actions={
              <>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "qrz", action: "test" })}>Test account</button>
                <button type="button" className="ghost" disabled={Boolean(busy)} onClick={() => void run({ service: "qrz", action: "upload" })}>Upload unsent</button>
              </>
            }
          />
        ) : null}
      </div>
    </div>
  );
}

function TqslLocation({
  settings,
  patch,
}: {
  settings: Settings;
  patch: (next: Partial<Settings>) => void;
}) {
  const [locations, setLocations] = useState<string[]>([]);
  const [certificates, setCertificates] = useState<{ call: string; name: string; expires: string }[]>([]);
  const [note, setNote] = useState("");
  const [looking, setLooking] = useState(false);
  const current = settings.lotw.tqslLocation;
  const options = locations.includes(current) || !current ? locations : [current, ...locations];
  const selectedCall = settings.lotw.tqslCall;

  async function look(browse: boolean) {
    setLooking(true);
    const result = await postService("/api/services/lotw/locations", { path: settings.lotw.tqslPath, browse });
    setLooking(false);
    setNote(result.message);
    const found = Array.isArray(result.locations) ? result.locations.filter((name) => name.trim()) : [];
    const certs = Array.isArray(result.certificates)
      ? result.certificates.filter((item) => item && item.call)
      : [];
    if (found.length > 0) setLocations(found);
    if (result.ok) setCertificates(certs);
    const nextLocation = current || (found.length === 1 ? found[0] : current);
    const knownCall = certs.some((item) => item.call === selectedCall);
    const nextCall = knownCall ? selectedCall : certs.length === 1 ? certs[0].call : selectedCall;
    if (result.path || nextLocation !== current || nextCall !== selectedCall) {
      patch({
        lotw: {
          ...settings.lotw,
          tqslPath: result.path || settings.lotw.tqslPath,
          tqslLocation: nextLocation,
          tqslCall: nextCall,
        },
      });
    }
  }

  useEffect(() => {
    void look(false);
    // The certificate list is read once when the LoTW tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const certLabel = (item: { call: string; name: string; expires: string }) =>
    `${item.call}${item.name ? ` — ${item.name}` : ""}${item.expires ? ` — through ${item.expires}` : ""}`;

  return (
    <>
      <label className="wide">
        TQSL location
        <span className="location-pick">
          {options.length > 0 ? (
            <DarkSelect
              value={current}
              placeholder="Select a TQSL location"
              groups={[{ options: options.map((name) => ({ value: name, label: name })) }]}
              onChange={(tqslLocation) => patch({ lotw: { ...settings.lotw, tqslLocation } })}
            />
          ) : (
            <input value={current} onChange={(event) => patch({ lotw: { ...settings.lotw, tqslLocation: event.target.value } })} placeholder="Home" />
          )}
          <button type="button" className="ghost" disabled={looking} onClick={() => void look(false)}>Find TQSL</button>
          <button type="button" className="ghost" disabled={looking} onClick={() => void look(true)}>Browse…</button>
        </span>
        {note ? <span className="location-note">{note}</span> : null}
      </label>
      <label className="wide">
        TQSL certificate
        {certificates.length > 0 ? (
          <DarkSelect
            value={selectedCall}
            placeholder="Select a certificate"
            groups={[{ options: certificates.map((item) => ({ value: item.call, label: certLabel(item) })) }]}
            onChange={(tqslCall) => patch({ lotw: { ...settings.lotw, tqslCall } })}
          />
        ) : (
          <span className="location-note">No callsign certificate found in Trusted QSL.</span>
        )}
      </label>
      <label className="wide">
        TQSL certificate password
        <input type="password" value={settings.lotw.tqslPassword} autoComplete="off" onChange={(event) => patch({ lotw: { ...settings.lotw, tqslPassword: event.target.value } })} />
      </label>
    </>
  );
}

function LotwActions({
  busy,
  onRun,
}: {
  busy: boolean;
  onRun: (action: "test" | "upload" | "confirm" | "verify", full?: boolean) => void;
}) {
  const commands: { title: string; detail: string; run: () => void }[] = [
    {
      title: "Test account",
      detail: "Check the LoTW username and password. The log is not changed.",
      run: () => onRun("test"),
    },
    {
      title: "Upload unsent",
      detail: "Sign QSOs that are not marked LoTW sent and upload them with TQSL. The send waits until LoTW lists the contact.",
      run: () => onRun("upload"),
    },
    {
      title: "Verify new uploads",
      detail: "Mark LoTW sent for QSOs LoTW accepted after the accepted-uploads cursor.",
      run: () => onRun("verify", false),
    },
    {
      title: "Verify all uploads",
      detail: "Mark LoTW sent for every QSO LoTW has accepted.",
      run: () => onRun("verify", true),
    },
    {
      title: "Download new confirmations",
      detail: "Mark LoTW received for confirmations newer than the confirmations cursor.",
      run: () => onRun("confirm", false),
    },
    {
      title: "Download all confirmations",
      detail: "Mark LoTW received for every confirmation LoTW has, including older ones.",
      run: () => onRun("confirm", true),
    },
  ];
  return (
    <ul className="command-list">
      {commands.map((command) => (
        <li key={command.title}>
          <div>
            <strong>{command.title}</strong>
            <p>{command.detail}</p>
          </div>
          <button type="button" className="ghost" disabled={busy} onClick={command.run}>
            Run
          </button>
        </li>
      ))}
    </ul>
  );
}

function ServicePanel({
  copy,
  unsent,
  busy,
  progress,
  result,
  fields,
  note,
  actions,
}: {
  copy: string;
  unsent: number;
  busy: string;
  progress?: string;
  result: string;
  fields: ReactNode;
  note?: string;
  actions: ReactNode;
}) {
  return (
    <>
      <p className="plain">{copy} Credentials stay on this computer. {unsent.toLocaleString()} not marked sent.</p>
      <div className="settings-grid">{fields}</div>
      {note ? <p className="plain note">{note}</p> : null}
      {busy ? <p className="service-result">{progress || "Working…"}</p> : null}
      <div className="service-actions">{actions}</div>
      {result ? <p className="service-result">{result}</p> : null}
    </>
  );
}

function ConnectPanel({
  inbound,
  onInbound,
}: {
  inbound: InboundView;
  onInbound: (next: {
    receiveEnabled: boolean;
    receivePort: number;
    sendEnabled: boolean;
    sendAddress: string;
    sendPort: number;
    httpPort: number;
  }) => Promise<string>;
}) {
  const [receivePort, setReceivePort] = useState(String(inbound.receivePort));
  const [sendPort, setSendPort] = useState(String(inbound.sendPort));
  const [sendAddress, setSendAddress] = useState(inbound.sendAddress);
  const [httpPort, setHttpPort] = useState(String(inbound.httpPort));
  const [note, setNote] = useState("");
  const [testing, setTesting] = useState(false);
  const status = inbound.error
    ? inbound.error
    : !inbound.receiveEnabled
      ? "UDP receive is off."
      : inbound.program
        ? `${inbound.program} is using this log.`
        : "Waiting for a contact on the UDP receive port.";

  useEffect(() => {
    setReceivePort(String(inbound.receivePort));
    setSendPort(String(inbound.sendPort));
    setSendAddress(inbound.sendAddress);
    setHttpPort(String(inbound.httpPort));
  }, [inbound.receivePort, inbound.sendPort, inbound.sendAddress, inbound.httpPort]);

  async function apply(patch: { receiveEnabled?: boolean; sendEnabled?: boolean } = {}) {
    const message = await onInbound({
      receiveEnabled: patch.receiveEnabled ?? inbound.receiveEnabled,
      receivePort: Number(receivePort),
      sendEnabled: patch.sendEnabled ?? inbound.sendEnabled,
      sendAddress: sendAddress.trim() || "127.0.0.1",
      sendPort: Number(sendPort),
      httpPort: Number(httpPort),
    });
    setNote(message);
  }

  async function testConnection() {
    setTesting(true);
    try {
      const result = await window.signalDx?.inbound("test", {
        sendAddress: sendAddress.trim() || "127.0.0.1",
        sendPort: Number(sendPort),
      });
      setNote(result?.message || "Could not test that connection.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <>
      <p className="plain">
        UDP send is 2331. UDP receive is 2333. A contact that omits power, radio, antenna, operator, or your grid uses the Station tab.
      </p>
      <h3 className="connect-heading">UDP Send</h3>
      <div className="settings-grid">
        <label className="check-line wide">
          <input type="checkbox" checked={inbound.sendEnabled} onChange={(event) => void apply({ sendEnabled: event.target.checked })} />
          Forward logged contacts using UDP
        </label>
        <label>
          Send address
          <input value={sendAddress} onChange={(event) => setSendAddress(event.target.value)} onBlur={() => void apply()} />
        </label>
        <label>
          Send port
          <input
            value={sendPort}
            inputMode="numeric"
            onChange={(event) => setSendPort(event.target.value.replace(/\D/g, "").slice(0, 5))}
            onBlur={() => void apply()}
          />
        </label>
        <div className="wide service-actions">
          <button type="button" className="ghost" disabled={testing} onClick={() => void testConnection()}>Test connection</button>
        </div>
      </div>
      <h3 className="connect-heading">UDP Receive</h3>
      <div className="settings-grid">
        <label className="check-line wide">
          <input type="checkbox" checked={inbound.receiveEnabled} onChange={(event) => void apply({ receiveEnabled: event.target.checked })} />
          Receive contacts using UDP
        </label>
        <label>
          Receive port
          <input
            value={receivePort}
            inputMode="numeric"
            onChange={(event) => setReceivePort(event.target.value.replace(/\D/g, "").slice(0, 5))}
            onBlur={() => void apply()}
          />
        </label>
        <label>
          HTTP port
          <input
            value={httpPort}
            inputMode="numeric"
            onChange={(event) => setHttpPort(event.target.value.replace(/\D/g, "").slice(0, 5))}
            onBlur={() => void apply()}
          />
        </label>
      </div>
      <p className="plain note">
        WSJT-X Reporting: turn on N1MM Logger+ Broadcasts and set 127.0.0.1 port {inbound.udpListening ? inbound.receivePort : receivePort}. Each contact logged here is sent to {inbound.sendAddress}:{inbound.sendEnabled ? inbound.sendPort : sendPort}.
      </p>
      <p className="plain note">{status}</p>
      {note ? <p className="service-result">{note}</p> : null}
    </>
  );
}

function DarkSelect({
  value,
  placeholder,
  groups,
  onChange,
}: {
  value: string;
  placeholder: string;
  groups: { label?: string; options: { value: string; label: string }[] }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0, width: 0, maxHeight: 280 });
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = groups.flatMap((group) => group.options).find((option) => option.value === value);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow));
    setBox({
      top: openUp ? rect.top - maxHeight - 2 : rect.bottom + 2,
      left: rect.left,
      width: rect.width,
      maxHeight,
    });
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("[data-current='true']")?.scrollIntoView({ block: "nearest" });
    function onPointer(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="dark-select" ref={rootRef}>
      <button type="button" ref={buttonRef} className="dark-select-button" onClick={toggle} aria-expanded={open}>
        <span>{current?.label || placeholder}</span>
        <span className="dark-select-caret" aria-hidden="true" />
      </button>
      {open ? (
        <div className="dark-select-menu" ref={menuRef} style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}>
          <button type="button" data-current={value === "" ? "true" : undefined} onClick={() => { onChange(""); setOpen(false); }}>
            {placeholder}
          </button>
          {groups.map((group, index) => (
            <div key={group.label ?? index}>
              {group.label ? <div className="dark-select-group">{group.label}</div> : null}
              {group.options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  data-current={option.value === value ? "true" : undefined}
                  className={option.value === value ? "on" : undefined}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

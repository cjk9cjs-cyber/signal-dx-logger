import { useState } from "react";
import {
  CABRILLO_CONTESTS,
  CATEGORY_ASSISTED,
  CATEGORY_BANDS,
  CATEGORY_MODES,
  CATEGORY_OPERATORS,
  CATEGORY_POWERS,
  CATEGORY_STATIONS,
  contestName,
  DEFAULT_CABRILLO,
  exportCabrillo,
  RECEIVED_FROM,
} from "../cabrillo.ts";
import type { CabrilloSettings, Qso, Settings } from "../types.ts";

const RECEIVED_LABEL: Record<(typeof RECEIVED_FROM)[number], string> = {
  exchange: "Received exchange, or grid",
  grid: "Grid",
  state: "State",
  cq: "CQ zone",
  name: "Name",
};

type CabrilloDialogProps = {
  settings: Settings;
  qsos: Qso[];
  onClose: () => void;
  onSave: (cabrillo: CabrilloSettings) => void;
};

export function CabrilloDialog({ settings, qsos, onClose, onSave }: CabrilloDialogProps) {
  const [header, setHeader] = useState<CabrilloSettings>({ ...DEFAULT_CABRILLO, ...settings.cabrillo });
  const [notice, setNotice] = useState("");

  function patch(partial: Partial<CabrilloSettings>) {
    setHeader((current) => ({ ...current, ...partial }));
  }

  function download() {
    const contest = contestName(header.contest);
    if (!contest) {
      setNotice("Enter the contest name, such as CQ-WW-CW or WW-DIGI.");
      return;
    }
    const call = (settings.myCall || settings.clublog.callsign || settings.lotw.ownCall).trim().toUpperCase();
    if (!call) {
      setNotice("Set your callsign on the Station tab first.");
      return;
    }
    const ranged = header.dates === "range";
    const start = ranged ? header.startDate.trim() : "";
    const end = ranged ? header.endDate.trim() : "";
    if (ranged && start && end && start > end) {
      setNotice("The start date is after the end date.");
      return;
    }
    const next = { ...header, contest, dates: ranged ? "range" : "all", startDate: header.startDate.trim(), endDate: header.endDate.trim() };
    const text = exportCabrillo(qsos, next, { callsign: call, name: settings.myName, grid: settings.myGrid });
    const qsoCount = text.split("\r\n").filter((line) => line.startsWith("QSO:")).length;
    if (qsoCount === 0) {
      setNotice(ranged && (start || end) ? "No contacts fall in that date range." : "None of these contacts have a callsign, date, and time.");
      return;
    }
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${call}-${contest}.log`;
    link.click();
    URL.revokeObjectURL(url);
    onSave(next);
    setNotice(`Wrote ${qsoCount.toLocaleString()} QSOs to ${call}-${contest}.log.`);
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="dialog" role="dialog" aria-labelledby="cabrillo-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="dialog-head">
          <h2 id="cabrillo-title">Cabrillo v3.0</h2>
          <button type="button" className="text-button" onClick={onClose}>Close</button>
        </div>
        <p className="plain">
          Writes the current view as a Cabrillo 3.0 contest log. Dates can be All, or a start and end that include both days. Sent exchange uses each QSO when one was logged, otherwise the value below. {qsos.length.toLocaleString()} contacts are in the view.
        </p>
        <div className="settings-grid">
          <label className="wide">
            Contest
            <input
              list="cabrillo-contests"
              value={header.contest}
              spellCheck={false}
              placeholder="CQ-WW-CW"
              onChange={(event) => patch({ contest: event.target.value.toUpperCase() })}
            />
            <datalist id="cabrillo-contests">
              {CABRILLO_CONTESTS.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
          <label>
            Dates
            <select value={header.dates === "range" ? "range" : "all"} onChange={(event) => patch({ dates: event.target.value })}>
              <option value="all">All</option>
              <option value="range">Date range</option>
            </select>
          </label>
          {header.dates === "range" ? (
            <>
              <label>
                Start date
                <input type="date" value={header.startDate} onChange={(event) => patch({ startDate: event.target.value })} />
              </label>
              <label>
                End date
                <input type="date" value={header.endDate} onChange={(event) => patch({ endDate: event.target.value })} />
              </label>
            </>
          ) : null}
          <label>
            Operator
            <select value={header.categoryOperator} onChange={(event) => patch({ categoryOperator: event.target.value })}>
              {CATEGORY_OPERATORS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            Band
            <select value={header.categoryBand} onChange={(event) => patch({ categoryBand: event.target.value })}>
              {CATEGORY_BANDS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            Mode
            <select value={header.categoryMode} onChange={(event) => patch({ categoryMode: event.target.value })}>
              {CATEGORY_MODES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            Power
            <select value={header.categoryPower} onChange={(event) => patch({ categoryPower: event.target.value })}>
              {CATEGORY_POWERS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            Assisted
            <select value={header.categoryAssisted} onChange={(event) => patch({ categoryAssisted: event.target.value })}>
              {CATEGORY_ASSISTED.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            Station
            <select value={header.categoryStation} onChange={(event) => patch({ categoryStation: event.target.value })}>
              {CATEGORY_STATIONS.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            Sent exchange
            <input value={header.sentExchange} placeholder={settings.myGrid || "EN52"} onChange={(event) => patch({ sentExchange: event.target.value.toUpperCase() })} />
          </label>
          <label>
            Received exchange
            <select value={header.receivedFrom} onChange={(event) => patch({ receivedFrom: event.target.value })}>
              {RECEIVED_FROM.map((item) => (
                <option key={item} value={item}>{RECEIVED_LABEL[item]}</option>
              ))}
            </select>
          </label>
          <label>
            Email
            <input value={header.email} autoComplete="off" onChange={(event) => patch({ email: event.target.value.trim() })} />
          </label>
          <label>
            Location
            <input value={header.location} placeholder="IL or DX" onChange={(event) => patch({ location: event.target.value.toUpperCase() })} />
          </label>
          <label className="wide">
            Club
            <input value={header.club} onChange={(event) => patch({ club: event.target.value })} />
          </label>
          <label className="wide">
            Operators
            <input value={header.operators} placeholder={settings.myCall || "K9CJS"} onChange={(event) => patch({ operators: event.target.value.toUpperCase() })} />
          </label>
          <label className="wide">
            Soapbox
            <input value={header.soapbox} onChange={(event) => patch({ soapbox: event.target.value })} />
          </label>
        </div>
        <div className="service-actions">
          <button type="button" className="primary" onClick={download}>Write Cabrillo file</button>
          {notice ? <span className="service-result">{notice}</span> : null}
        </div>
      </div>
    </div>
  );
}

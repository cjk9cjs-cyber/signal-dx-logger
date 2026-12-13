import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BANDS, MODES, normalizeDate, normalizeTime, utcDate, utcTime } from "../bands.ts";
import type { ContactStatus } from "../status.ts";
import { CA_PROVINCES, US_STATES } from "../places.ts";
import { allEntities } from "../dxcc.ts";
import { formatBearing, formatDistance, gridToLatLon, bearingDeg, distanceKm } from "../grid.ts";
import type { FormState } from "../types.ts";

const ENTITIES = allEntities();

type EntryFormProps = {
  form: FormState;
  editing: boolean;
  status: ContactStatus | null;
  myGrid: string;
  focusToken: number;
  confirmDelete: boolean;
  onChange: (patch: Partial<FormState>) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onDelete: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
};

export function EntryForm({
  form,
  editing,
  status,
  myGrid,
  focusToken,
  confirmDelete,
  onChange,
  onSubmit,
  onCancel,
  onDelete,
  onAskDelete,
  onCancelDelete,
}: EntryFormProps) {
  const callRef = useRef<HTMLInputElement>(null);
  const uid = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const ready = form.call.trim().length >= 3;

  useEffect(() => {
    callRef.current?.focus();
  }, [focusToken]);

  const home = gridToLatLon(myGrid);
  const there = gridToLatLon(form.grid);
  const distance = home && there ? distanceKm(home, there) : null;
  const bearing = home && there && distance !== null && distance > 1 ? bearingDeg(home, there) : null;
  const stateChoices = form.dxcc === 1 ? CA_PROVINCES : form.dxcc === 291 || form.dxcc === 6 || form.dxcc === 110 ? US_STATES : null;

  return (
    <form
      className="entry"
      onSubmit={(event) => {
        event.preventDefault();
        if (!confirmDelete) onSubmit();
      }}
    >
      <div className="entry-grid">
        <Field label="Callsign" className="span-3" htmlFor={`${uid}-call`}>
          <input
            id={`${uid}-call`}
            ref={callRef}
            className="call-input"
            value={form.call}
            spellCheck={false}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder="W1AW"
            onChange={(event) => onChange({ call: event.target.value })}
          />
        </Field>
        <Field label="Date UTC" htmlFor={`${uid}-date`}>
          <input
            id={`${uid}-date`}
            value={form.date}
            onChange={(event) => onChange({ date: event.target.value, dateLive: false })}
            onBlur={(event) => onChange({ date: normalizeDate(event.target.value), dateLive: false })}
          />
        </Field>
        <Field label="Time UTC" className="span-2" htmlFor={`${uid}-time`}>
          <div className="time-row">
            <input
              id={`${uid}-time`}
              value={form.timeOn}
              onChange={(event) => onChange({ timeOn: event.target.value, timeLive: false })}
              onBlur={(event) => onChange({ timeOn: normalizeTime(event.target.value), timeLive: false })}
            />
            <button
              type="button"
              className="tiny"
              onClick={() => {
                const now = new Date();
                onChange({ date: utcDate(now), timeOn: utcTime(now), dateLive: true, timeLive: true });
              }}
            >
              Now
            </button>
          </div>
        </Field>
        <Field label="Band" htmlFor={`${uid}-band`}>
          <select id={`${uid}-band`} value={form.band} onChange={(event) => onChange({ band: event.target.value })}>
            {BANDS.map((band) => (
              <option key={band}>{band}</option>
            ))}
          </select>
        </Field>
        <Field label="MHz" htmlFor={`${uid}-freq`}>
          <input
            id={`${uid}-freq`}
            className="mono"
            inputMode="decimal"
            value={form.freq}
            onChange={(event) => onChange({ freq: event.target.value })}
          />
        </Field>
        <Field label="Mode" htmlFor={`${uid}-mode`}>
          <select id={`${uid}-mode`} value={form.mode} onChange={(event) => onChange({ mode: event.target.value })}>
            {MODES.map((mode) => (
              <option key={mode}>{mode}</option>
            ))}
          </select>
        </Field>
        <Field label="RST out" htmlFor={`${uid}-sent`}>
          <input id={`${uid}-sent`} className="mono" value={form.rstSent} onChange={(event) => onChange({ rstSent: event.target.value })} />
        </Field>
        <Field label="RST in" htmlFor={`${uid}-rcvd`}>
          <input id={`${uid}-rcvd`} className="mono" value={form.rstRcvd} onChange={(event) => onChange({ rstRcvd: event.target.value })} />
        </Field>
        <Field label="Sent exch" htmlFor={`${uid}-stx`}>
          <input id={`${uid}-stx`} className="mono" value={form.exchSent} placeholder="Grid, section, or serial" onChange={(event) => onChange({ exchSent: event.target.value.toUpperCase() })} />
        </Field>
        <Field label="Rcvd exch" htmlFor={`${uid}-srx`}>
          <input id={`${uid}-srx`} className="mono" value={form.exchRcvd} placeholder="Their exchange" onChange={(event) => onChange({ exchRcvd: event.target.value.toUpperCase() })} />
        </Field>

        <Field label="Name" className="span-2" htmlFor={`${uid}-name`}>
          <input id={`${uid}-name`} value={form.name} onChange={(event) => onChange({ name: event.target.value })} />
        </Field>
        <Field label="QTH" className="span-2" htmlFor={`${uid}-qth`}>
          <input id={`${uid}-qth`} value={form.qth} onChange={(event) => onChange({ qth: event.target.value })} />
        </Field>
        <Field label="Grid" htmlFor={`${uid}-grid`}>
          <input
            id={`${uid}-grid`}
            className="mono"
            value={form.grid}
            onChange={(event) => onChange({ grid: event.target.value.toUpperCase() })}
          />
        </Field>
        <Field label={form.dxcc === 1 ? "Prov" : "State"} htmlFor={`${uid}-state`}>
          {stateChoices ? (
            <select id={`${uid}-state`} value={form.state} onChange={(event) => onChange({ state: event.target.value })}>
              <option value="" />
              {stateChoices.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code}
                </option>
              ))}
            </select>
          ) : (
            <input id={`${uid}-state`} value={form.state} onChange={(event) => onChange({ state: event.target.value })} />
          )}
        </Field>
        <Field label="Country" className="span-2" htmlFor={`${uid}-country`}>
          <input
            id={`${uid}-country`}
            list="dxcc-entities"
            value={form.country}
            onChange={(event) => onChange({ country: event.target.value })}
          />
        </Field>
        <Field label="Comment" className="span-3" htmlFor={`${uid}-comment`}>
          <input id={`${uid}-comment`} value={form.comment} onChange={(event) => onChange({ comment: event.target.value })} />
        </Field>
      </div>

      <datalist id="dxcc-entities">
        {ENTITIES.map((entity) => (
          <option key={entity.id} value={entity.name} />
        ))}
      </datalist>

      <div className="info-bar">
        <div className="info-main">
          {status ? <span className={`pill ${status.pill}`}>{status.label}</span> : <span className="pill idle">Ready</span>}
          <span className="entity-name">{form.country || (ready ? "Unknown prefix" : "Enter a callsign")}</span>
          {form.continent ? <span className="meta">{form.continent}</span> : null}
          {form.cqZone !== null ? <span className="meta">CQ {form.cqZone}</span> : null}
          {form.ituZone !== null ? <span className="meta">ITU {form.ituZone}</span> : null}
          {bearing !== null ? <span className="meta">SP {formatBearing(bearing)}</span> : null}
          {distance !== null ? <span className="meta">{formatDistance(distance)}</span> : null}
          {!home && form.grid ? <span className="meta warn">Set your grid for beam headings</span> : null}
          {status ? <span className="detail">{status.detail}</span> : null}
        </div>
        <div className="qsl-row">
          <Toggle on={form.qslSent} label="QSL S" onClick={() => onChange({ qslSent: !form.qslSent })} />
          <Toggle on={form.qslRcvd} label="QSL R" onClick={() => onChange({ qslRcvd: !form.qslRcvd })} />
          <Toggle on={form.lotwSent} label="LoTW S" onClick={() => onChange({ lotwSent: !form.lotwSent })} />
          <Toggle on={form.lotwRcvd} label="LoTW R" onClick={() => onChange({ lotwRcvd: !form.lotwRcvd })} />
        </div>
      </div>

      {status && status.previous.length > 0 ? (
        <div className="previous">
          {status.previous.map((qso) => (
            <span key={qso.id} className="prev-chip">
              {qso.date} {qso.band} {qso.mode}
            </span>
          ))}
        </div>
      ) : null}

      <div className="entry-actions">
        <button type="button" className="text-button" onClick={() => setDetailsOpen((open) => !open)}>
          {detailsOpen ? "Hide details" : "Details"}
        </button>
        <div className="action-right">
          {editing && !confirmDelete ? (
            <button type="button" className="text-button danger" onClick={onAskDelete}>
              Delete
            </button>
          ) : null}
          {confirmDelete ? (
            <span className="confirm-delete">
              Delete this QSO?
              <button type="button" className="text-button danger" onClick={onDelete}>
                Yes
              </button>
              <button type="button" className="text-button" onClick={onCancelDelete}>
                No
              </button>
            </span>
          ) : null}
          {editing ? (
            <button type="button" className="ghost" onClick={onCancel}>
              Cancel
            </button>
          ) : null}
          <button type="submit" className="log-button" disabled={!ready || confirmDelete}>
            {editing ? "Update" : "Log QSO"}
            <kbd>Enter</kbd>
          </button>
        </div>
      </div>

      {detailsOpen ? (
        <div className="details-grid">
          <Field label="Time off" htmlFor={`${uid}-off`}>
            <input
              id={`${uid}-off`}
              value={form.timeOff}
              onChange={(event) => onChange({ timeOff: event.target.value })}
              onBlur={(event) => onChange({ timeOff: normalizeTime(event.target.value) })}
            />
          </Field>
          <Field label="Power W" htmlFor={`${uid}-power`}>
            <input id={`${uid}-power`} value={form.txPower} onChange={(event) => onChange({ txPower: event.target.value })} />
          </Field>
          <Field label="Radio" htmlFor={`${uid}-rig`}>
            <input id={`${uid}-rig`} value={form.myRig} onChange={(event) => onChange({ myRig: event.target.value })} />
          </Field>
          <Field label="Antenna" htmlFor={`${uid}-ant`}>
            <input id={`${uid}-ant`} value={form.antenna} onChange={(event) => onChange({ antenna: event.target.value })} />
          </Field>
          <Field label="IOTA" htmlFor={`${uid}-iota`}>
            <input id={`${uid}-iota`} value={form.iota} onChange={(event) => onChange({ iota: event.target.value.toUpperCase() })} />
          </Field>
          <Field label="Operator" htmlFor={`${uid}-op`}>
            <input id={`${uid}-op`} value={form.operator} onChange={(event) => onChange({ operator: event.target.value.toUpperCase() })} />
          </Field>
          <Field label="My grid" htmlFor={`${uid}-mygrid`}>
            <input id={`${uid}-mygrid`} value={form.myGrid} onChange={(event) => onChange({ myGrid: event.target.value.toUpperCase() })} />
          </Field>
          <div className="qsl-row details-qsl">
            <Toggle on={form.eqslSent} label="eQSL S" onClick={() => onChange({ eqslSent: !form.eqslSent })} />
            <Toggle on={form.eqslRcvd} label="eQSL R" onClick={() => onChange({ eqslRcvd: !form.eqslRcvd })} />
          </div>
        </div>
      ) : null}
    </form>
  );
}

function Field({
  label,
  htmlFor,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`field ${className ?? ""}`} htmlFor={htmlFor}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={on ? "chip on" : "chip"} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );
}

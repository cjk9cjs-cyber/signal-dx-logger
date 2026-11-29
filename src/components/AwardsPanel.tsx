import { useMemo, useState } from "react";
import { AWARD_BANDS } from "../bands.ts";
import type { AwardSummary } from "../awards.ts";

const SHORT: Record<string, string> = {
  "160m": "160",
  "80m": "80",
  "40m": "40",
  "30m": "30",
  "20m": "20",
  "17m": "17",
  "15m": "15",
  "12m": "12",
  "10m": "10",
  "6m": "6",
};

export function AwardsPanel({ summary, onClose }: { summary: AwardSummary; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"worked" | "needed">("worked");
  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return summary.rows
      .filter((row) => (show === "worked" ? row.worked : !row.worked))
      .filter((row) => !needle || row.name.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [summary.rows, query, show]);

  return (
    <aside className="awards">
      <div className="awards-head">
        <h2>Awards</h2>
        <button type="button" className="text-button" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="award-stats">
        <Stat label="DXCC worked" value={summary.dxccWorked} hint={`${summary.dxccConfirmed} confirmed`} />
        <Stat label="WAS" value={`${summary.wasWorked}/50`} hint={`${summary.wasConfirmed} confirmed`} />
      </div>
      <p className="award-note">A green dot is confirmed on that band. Amber is worked. Paper QSL, LoTW, or eQSL received counts as confirmed.</p>
      <div className="was-missing">
        <span>WAS needed</span>
        <strong>{summary.missingStates.length === 0 ? "All 50" : summary.missingStates.join(" ")}</strong>
      </div>
      <div className="award-tools">
        <input value={query} placeholder="Find an entity" onChange={(event) => setQuery(event.target.value)} />
        <button type="button" className={show === "worked" ? "chip on" : "chip"} onClick={() => setShow("worked")}>
          Worked
        </button>
        <button type="button" className={show === "needed" ? "chip on" : "chip"} onClick={() => setShow("needed")}>
          Needed
        </button>
      </div>
      <div className="award-scroll">
        <table className="award-table">
          <thead>
            <tr>
              <th>Entity</th>
              {AWARD_BANDS.map((band) => (
                <th key={band}>{SHORT[band]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <span className="entity">{row.name}</span>
                  <span className="cont">{row.continent}</span>
                </td>
                {AWARD_BANDS.map((band) => {
                  const cell = row.bands[band];
                  const kind = cell?.confirmed ? "confirmed" : cell?.worked ? "worked" : "";
                  return (
                    <td key={band}>
                      <span className={`dot ${kind}`} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </aside>
  );
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      <em>{hint}</em>
    </div>
  );
}

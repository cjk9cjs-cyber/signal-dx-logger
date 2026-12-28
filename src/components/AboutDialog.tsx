import type { UpdateStatus } from "../services/client.ts";

const CREATOR = "CJ Schmit/SchmitForge Digital";
const CALL = "K9CJS";
const EMAIL = "cj.k9cjs@gmail.com";
const VERSION_DATE = "December 26, 2026";
const DATE_CREATED = "November 28, 2026";
const TAGLINE = "Windows ham radio logbook.";
const ACKNOWLEDGMENTS =
  "Signal DX Logbook uses parts of other open amateur-radio projects:\n\n" +
  "• ADIF — the Amateur Data Interchange Format, maintained by the ADIF Development Group.\n" +
  "• WSJT-X — the UDP logging packets (QSO Logged and Logged ADIF) by Joe Taylor, K1JT, and the WSJT Development Group.\n" +
  "• LoTW — confirmation status from ARRL Logbook of the World, using Trusted QSL on this computer.\n\n" +
  "Those projects remain the property of their respective authors and are subject " +
  "to their own licenses. Signal DX Logbook is not affiliated with or endorsed by the ADIF Development Group, WSJT-X, or the ARRL.";

export function AboutDialog({
  info,
  onClose,
  onCheck,
  onInstall,
  onStartup,
  onNotes,
  onReadme,
  onHowto,
  onReleases,
  onWebsite,
}: {
  info: UpdateStatus;
  onClose: () => void;
  onCheck: () => Promise<void>;
  onInstall: () => Promise<void>;
  onStartup: (enabled: boolean) => Promise<void>;
  onNotes: () => void;
  onReadme: () => void;
  onHowto: () => void;
  onReleases: () => void;
  onWebsite: () => void;
}) {
  return (
    <div className="overlay" role="presentation" onMouseDown={onClose}>
      <div className="dialog about-dialog" role="dialog" aria-labelledby="about-title" onMouseDown={(event) => event.stopPropagation()}>
        <div className="dialog-head">
          <h2 id="about-title">About</h2>
          <button type="button" className="text-button" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="about-name">Signal DX Logbook</p>
        <dl className="about-meta">
          <dt>Creator</dt>
          <dd>{CREATOR}</dd>
          <dt>Call sign</dt>
          <dd>{CALL}</dd>
          <dt>Email</dt>
          <dd>{EMAIL}</dd>
          <dt>Website</dt>
          <dd>
            <button type="button" className="about-link" onClick={onWebsite}>
              schmitforge.com
            </button>
          </dd>
          <dt>Version</dt>
          <dd>{info.currentVersion || "1.2.10"}</dd>
          <dt>Version date</dt>
          <dd>{VERSION_DATE}</dd>
          <dt>Date created</dt>
          <dd>{DATE_CREATED}</dd>
        </dl>
        <p className="about-tagline">{TAGLINE}</p>

        <h3 className="about-heading">Updates</h3>
        <label className="check-line about-check">
          <input
            type="checkbox"
            checked={info.checkOnStartup !== false}
            onChange={(event) => void onStartup(event.target.checked)}
          />
          Check for updates automatically on startup
        </label>
        {info.status ? <p className="plain note">{info.status}</p> : null}
        {info.downloading ? (
          <div className="update-progress" aria-valuenow={info.progress ?? 0} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${info.progress ?? 0}%` }} />
          </div>
        ) : null}
        <div className="service-actions">
          <button type="button" className="ghost" disabled={info.checking || info.downloading} onClick={() => void onCheck()} title="Check GitHub Releases for a newer version of Signal DX Logbook">
            Check for updates
          </button>
          {info.updateAvailable ? (
            <button type="button" className="log-button" disabled={info.downloading} onClick={() => void onInstall()} title="Download the verified Setup installer, close Signal DX Logbook, and launch the upgrade">
              Download & install update
            </button>
          ) : null}
          {info.updateAvailable ? (
            <button type="button" className="ghost" onClick={onNotes} title="Open this release on GitHub">
              Release notes
            </button>
          ) : null}
        </div>
        {info.updateAvailable && info.notes ? <p className="service-result">{info.notes}</p> : null}

        <h3 className="about-heading">Documentation</h3>
        <div className="service-actions">
          <button type="button" className="ghost" onClick={onHowto} title="Opens the operator guide">
            How to
          </button>
          <button type="button" className="ghost" onClick={onReadme} title="Opens the project README">
            Open README
          </button>
          <button type="button" className="ghost" onClick={onReleases} title="GitHub Releases (installer)">
            Releases
          </button>
        </div>
        <p className="about-docs">How to use Signal DX Logbook covers logging, logbooks, ADIF and ADIX, QRZ, LoTW, and WSJT-X.</p>

        <h3 className="about-heading">Acknowledgments</h3>
        <p className="about-ack">{ACKNOWLEDGMENTS}</p>
      </div>
    </div>
  );
}

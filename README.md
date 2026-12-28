# Signal DX Logbook

A Windows logbook. Type a callsign, confirm the DXCC entity, and press Enter. Each log is its own SQLite database file, so more than one log can live on this computer.

**[Download Signal DX Logbook for Windows (SignalDX-Logbook-Setup.exe)](https://github.com/cjk9cjs-cyber/signal-dx-logger/releases/latest/download/SignalDX-Logbook-Setup.exe)** — [All releases](https://github.com/cjk9cjs-cyber/signal-dx-logger/releases)

Operators: [How to use Signal DX Logbook](HOWTO.pdf).

```bash
npm install
npm run dev
```

`npm run dev` opens the desktop window. `npm run dist` builds the Windows installer when the app is ready to ship.

Import and export ADIF so the log can move to another logging program. Settings holds the station, plus LoTW, eQSL, Club Log, QSL Shack, and QRZ. LoTW download checks that account and marks QSOs it has accepted or confirmed. LoTW upload uses Trusted QSL installed on this PC.

Other programs on this computer can use the open log. Settings, Connect is on by default. WSJT-X style UDP (QSO Logged and Logged ADIF) listens on `127.0.0.1:2237`. Any other program can use HTTP on `127.0.0.1:7701`:

- `GET /station` returns the Station tab: call, grid, name, state, country, power, radio, and antenna. Passwords and upload keys are not included.
- `POST /qso` with `Content-Type: application/json` adds a contact. Send `call`, `date` (`YYYY-MM-DD`), and `time` (`HHMM`). Band, frequency in MHz, mode, reports, grid, name, and comment are optional. Blank power, radio, antenna, operator, and your grid are filled from the Station tab.
- `POST /adif` with `Content-Type: application/adif` adds an ADIF record.

Only `127.0.0.1` is accepted. A website in a browser cannot call these addresses.

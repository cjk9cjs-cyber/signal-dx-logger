import assert from "node:assert/strict";
import { adifHeaderFields, exportAdif, exportAdix, parseAdif, parseAdix } from "../src/adif.ts";
import { DEFAULT_CABRILLO, exportCabrillo } from "../src/cabrillo.ts";
import { bandForFreq, parseFreqMhz } from "../src/bands.ts";
import { allEntities, lookupCall } from "../src/dxcc.ts";
import { applyQrzToForm, emptyForm, formFromQso, qsoFromForm, reduceForm } from "../src/formLogic.ts";
import { applyEqslInbox, applyLotwConfirmations, applyLotwUploads } from "../src/services/match.ts";
import type { Qso } from "../src/types.ts";
import { distanceKm, gridToLatLon } from "../src/grid.ts";
import { placeRemoteQso } from "../src/inboundLog.ts";
import { clublogDateTime } from "../src/services/run.ts";
import { DEFAULT_SETTINGS, settingsFromUnknown } from "../src/settings.ts";

const seen = new Map<string, string>();
const ids = new Set<number>();
for (const entity of allEntities()) {
  assert.equal(ids.has(entity.id), false, `duplicate entity ${entity.id}`);
  ids.add(entity.id);
  for (const prefix of entity.prefixes) {
    assert.equal(prefix, prefix.toUpperCase());
    const owner = seen.get(prefix);
    assert.equal(owner, undefined, `duplicate prefix ${prefix}: ${owner} and ${entity.name}`);
    seen.set(prefix, entity.name);
  }
}
assert.ok(allEntities().length >= 300, `only ${allEntities().length} entities`);

const cases: [string, string][] = [
  ["W1AW", "United States"],
  ["KH6/W1AW", "Hawaii"],
  ["W1AW/KH6", "Hawaii"],
  ["W1AW/M", "United States"],
  ["W1AW/MM", "United States"],
  ["W1AW/AM", "United States"],
  ["JA1ABC", "Japan"],
  ["VE3ABC", "Canada"],
  ["G4ABC", "England"],
  ["M0ABC", "England"],
  ["GM4ABC", "Scotland"],
  ["GW4ABC", "Wales"],
  ["GI4ABC", "Northern Ireland"],
  ["EA8/OH2BH", "Canary Islands"],
  ["OH2BH/EA8", "Canary Islands"],
  ["VK2ABC", "Australia"],
  ["VK6ABC", "Australia"],
  ["ZL2ABC", "New Zealand"],
  ["PY2ABC", "Brazil"],
  ["F8ABC", "France"],
  ["DL1ABC", "Germany"],
  ["I2ABC", "Italy"],
  ["IS0ABC", "Sardinia"],
  ["SV5ABC", "Dodecanese"],
  ["SV9ABC", "Crete"],
  ["UA3AAA", "European Russia"],
  ["UA0AAA", "Asiatic Russia"],
  ["UA2AAA", "Kaliningrad"],
  ["UR5AAA", "Ukraine"],
  ["4U1UN", "United Nations HQ"],
  ["4U1ITU", "ITU HQ"],
  ["KG4AA", "Guantanamo Bay"],
  ["KG4ABC", "United States"],
  ["VP8/G", "South Georgia"],
  ["VP8ABC", "Falkland Islands"],
  ["3D2/R", "Rotuma"],
  ["3D2ABC", "Fiji"],
  ["FO/M", "Marquesas"],
  ["JD1ABC", "Ogasawara"],
  ["JD1M", "Minami Torishima"],
  ["KH7K", "Kure Island"],
  ["KP4AAA", "Puerto Rico"],
  ["AM1ABC", "Spain"],
  ["KL7AA", "Alaska"],
  ["9M6ABC", "East Malaysia"],
  ["9M2ABC", "West Malaysia"],
];

for (const [call, country] of cases) {
  const hit = lookupCall(call);
  assert.ok(hit, `${call} did not resolve`);
  assert.equal(hit.name, country, `${call} -> ${hit.name}, expected ${country}`);
}

assert.equal(lookupCall("W6ABC")?.cq, 3);
assert.equal(lookupCall("W1AW")?.cq, 5);
assert.equal(lookupCall(""), null);

const home = gridToLatLon("FN20");
const far = gridToLatLon("IO91");
assert.ok(home && far);
const km = distanceKm(home, far);
assert.ok(km > 4000 && km < 7000, `unexpected distance ${km}`);

assert.equal(parseFreqMhz("14.074"), 14.074);
assert.equal(parseFreqMhz("14074"), 14.074);
assert.equal(bandForFreq(7.074), "40m");

assert.equal(clublogDateTime("2026-01-02", "14:03"), "2026-01-02T14:03:00Z");
assert.equal(clublogDateTime("20260102", "140305"), "2026-01-02T14:03:05Z");
assert.equal(clublogDateTime("bad", "1403"), "");
const migrated = settingsFromUnknown({ clublog: { email: "a@b.c", password: "secret", callsign: "k9cjs", token: "cl_abc" } });
assert.equal(migrated.clublog.token, "cl_abc");
assert.equal(migrated.clublog.callsign, "k9cjs");
assert.equal(Object.hasOwn(migrated.clublog, "email"), false);
assert.equal(migrated.qslshack.apiKey, "");
assert.equal(migrated.qslshack.stationId, "");
const shack = settingsFromUnknown({ qslshack: { apiKey: "shack-key", stationId: "12" } });
assert.equal(shack.qslshack.apiKey, "shack-key");
assert.equal(shack.qslshack.stationId, "12");

const settings = { ...DEFAULT_SETTINGS, myCall: "K0XYZ", myGrid: "EN35" };
let form = reduceForm(emptyForm(settings), { call: "w1aw" });
assert.equal(form.call, "W1AW");
assert.equal(form.country, "United States");
assert.equal(form.dxcc, 291);
form = reduceForm(form, { freq: "7.074" });
assert.equal(form.band, "40m");
form = reduceForm(emptyForm(settings), { mode: "FT8" });
assert.equal(form.rstSent, "599");
assert.equal(form.freq, "14.074");

const qrzInfo = {
  call: "JA1ABC",
  name: "Taro",
  qth: "Tokyo",
  state: "",
  grid: "pm95",
  country: "Japan",
  cqZone: 25,
  ituZone: 45,
  iota: "AS-007",
};
let looked = applyQrzToForm(reduceForm(emptyForm(settings), { call: "JA1ABC" }), qrzInfo);
assert.equal(looked.name, "Taro");
assert.equal(looked.qth, "Tokyo");
assert.equal(looked.grid, "PM95");
assert.equal(looked.country, "Japan");
assert.equal(looked.cqZone, 25);
assert.equal(looked.iota, "AS-007");
looked = applyQrzToForm(reduceForm(looked, { name: "Mine" }), qrzInfo);
assert.equal(looked.name, "Mine");
looked = applyQrzToForm(reduceForm(looked, { country: "Canada" }), qrzInfo);
assert.equal(looked.country, "Canada");
assert.equal(looked.dxcc, 1);
const nextCall = reduceForm(applyQrzToForm(reduceForm(emptyForm(settings), { call: "JA1ABC" }), qrzInfo), { call: "W1AW" });
assert.equal(nextCall.name, "");
assert.equal(nextCall.iota, "");
assert.equal(nextCall.country, "United States");

const qso = qsoFromForm(reduceForm(emptyForm(settings), { call: "JA1ABC", name: "Taro" }), undefined, new Date("2026-11-28T22:04:00Z"));
const adi = exportAdif([qso]);
const parsed = parseAdif(adi);
assert.equal(parsed.length, 1);
assert.equal(parsed[0]?.call, "JA1ABC");
assert.equal(parsed[0]?.country, "Japan");
assert.equal(parsed[0]?.dxcc, 339);
assert.equal(parsed[0]?.name, "Taro");
assert.equal(parsed[0]?.date, "2026-11-28");
const marked = { ...qso, name: "A & B" };
const adx = exportAdix([marked]);
assert.equal(adx.includes("<CALL>JA1ABC</CALL>"), true);
assert.equal(adx.includes("<NAME>A &amp; B</NAME>"), true);
assert.equal(adx.includes("<ADX>"), true);
const fromAdx = parseAdix(adx);
assert.equal(fromAdx.length, 1);
assert.equal(fromAdx[0]?.call, "JA1ABC");
assert.equal(fromAdx[0]?.name, "A & B");

const saved = { ...qso, clublogSent: "Y" as const, qslshackSent: "Y" as const, qrzSent: "Y" as const };
const edited = qsoFromForm(formFromQso(saved), saved, new Date("2026-11-28T22:04:00Z"));
assert.equal(edited.clublogSent, "Y");
assert.equal(edited.qslshackSent, "Y");
assert.equal(edited.qrzSent, "Y");

function sample(partial: Partial<Qso>): Qso {
  return {
    id: "local",
    call: "W1AW",
    date: "2024-01-02",
    timeOn: "12:00",
    timeOff: "",
    band: "20m",
    freq: 14.2,
    mode: "SSB",
    rstSent: "59",
    rstRcvd: "59",
    exchSent: "",
    exchRcvd: "",
    name: "",
    qth: "",
    grid: "",
    state: "",
    country: "United States",
    dxcc: 291,
    continent: "NA",
    cqZone: 5,
    ituZone: 8,
    comment: "",
    qslSent: "N",
    qslRcvd: "N",
    lotwSent: "N",
    lotwRcvd: "N",
    eqslSent: "N",
    eqslRcvd: "N",
    clublogSent: "N",
    qslshackSent: "N",
    qrzSent: "N",
    txPower: "",
    myRig: "",
    antenna: "",
    iota: "",
    operator: "",
    myGrid: "",
    createdAt: 1,
    updatedAt: 1,
    ...partial,
  };
}

const lotwFile = "<APP_LoTW_LASTQSL:19>2024-06-01 12:00:00<EOH><CALL:4>W1AW<QSO_DATE:8>20240102<TIME_ON:4>1205<BAND:3>20M<MODE:3>SSB<EOR>";
assert.equal(adifHeaderFields(lotwFile).APP_LOTW_LASTQSL, "2024-06-01 12:00:00");
const confirmed = applyLotwConfirmations([sample({})], parseAdif(lotwFile));
assert.equal(confirmed.matched, 1);
assert.equal(confirmed.changed[0]?.lotwRcvd, "Y");
assert.equal(confirmed.changed[0]?.lotwSent, "Y");

const ft8 = applyLotwConfirmations(
  [sample({ mode: "FT8" })],
  parseAdif("<EOH><CALL:4>W1AW<QSO_DATE:8>20240102<TIME_ON:4>1200<BAND:3>20M<MODE:4>DATA<EOR>"),
);
assert.equal(ft8.matched, 1);

const offTime = applyLotwConfirmations(
  [sample({})],
  parseAdif("<EOH><CALL:4>W1AW<QSO_DATE:8>20240102<TIME_ON:4>1430<BAND:3>20M<MODE:3>SSB<EOR>"),
);
assert.equal(offTime.matched, 0);

const modeOnly = applyLotwConfirmations(
  [sample({ mode: "FT8" })],
  parseAdif("<EOH><CALL:4>W1AW<QSO_DATE:8>20240102<TIME_ON:4>1200<BAND:3>20M<MODE:3>SSB<EOR>"),
);
assert.equal(modeOnly.matched, 1);

const closer = applyLotwUploads(
  [sample({ id: "early", timeOn: "12:00" }), sample({ id: "late", timeOn: "12:20" })],
  parseAdif("<EOH><CALL:4>W1AW<QSO_DATE:8>20240102<TIME_ON:4>1218<BAND:3>20M<MODE:3>SSB<EOR>"),
);
assert.equal(closer.changed[0]?.id, "late");
assert.equal(closer.changed[0]?.lotwSent, "Y");
assert.equal(closer.changed[0]?.lotwRcvd, "N");

const inbox = applyEqslInbox(
  [sample({ eqslSent: "Y" })],
  parseAdif("<EOH><CALL:4>W1AW<QSO_DATE:8>20240102<TIME_ON:4>1200<BAND:3>20M<MODE:3>SSB<EOR>"),
);
assert.equal(inbox.changed[0]?.eqslRcvd, "Y");
assert.equal(inbox.changed[0]?.eqslSent, "Y");

const logged = sample({ name: "Hiram Percy Maxim", qth: "Newington", grid: "FN31pr" });
const followUp = placeRemoteQso([logged], sample({ id: "again", name: "", qth: "", grid: "" }), true);
assert.equal(followUp.added, false);
assert.equal(followUp.saved?.name, "Hiram Percy Maxim");
assert.equal(followUp.saved?.qth, "Newington");
assert.equal(followUp.saved?.grid, "FN31pr");
assert.equal(followUp.saved?.id, "local");

const cabrillo = exportCabrillo(
  [
    sample({ call: "W1AW", freq: 14.074, mode: "FT8", grid: "FN31", date: "2026-01-02", timeOn: "14:03", rstSent: "599", rstRcvd: "-15", exchRcvd: "" }),
    sample({ call: "JA1ABC", freq: 7.074, mode: "CW", date: "2026-01-02", timeOn: "13:00", rstSent: "599", rstRcvd: "599", exchSent: "042", exchRcvd: "007" }),
  ],
  { ...DEFAULT_CABRILLO, contest: "ww digi", sentExchange: "EN52", receivedFrom: "exchange", email: "cj@example.com" },
  { callsign: "K9CJS", name: "CJ Schmit", grid: "EN52" },
);
assert.equal(cabrillo.startsWith("START-OF-LOG: 3.0\r\n"), true);
assert.equal(cabrillo.includes("CONTEST: WW-DIGI"), true);
assert.equal(cabrillo.includes("CALLSIGN: K9CJS"), true);
assert.equal(cabrillo.includes("QSO: 7074 CW 2026-01-02 1300 K9CJS 599 042 JA1ABC 599 007 0"), true);
assert.equal(cabrillo.includes("QSO: 14074 DG 2026-01-02 1403 K9CJS 599 EN52 W1AW -15 FN31 0"), true);
const ranged = exportCabrillo(
  [
    sample({ call: "W1AW", date: "2026-01-01", timeOn: "12:00" }),
    sample({ call: "JA1ABC", date: "2026-01-02", timeOn: "12:00" }),
    sample({ call: "K1ABC", date: "2026-01-03", timeOn: "12:00" }),
  ],
  { ...DEFAULT_CABRILLO, contest: "CQ-WW-CW", dates: "range", startDate: "2026-01-02", endDate: "2026-01-02" },
  { callsign: "K9CJS", name: "CJ", grid: "EN52" },
);
assert.equal(ranged.includes("JA1ABC"), true);
assert.equal(ranged.includes("W1AW"), false);
assert.equal(ranged.includes("K1ABC"), false);
const everyDay = exportCabrillo(
  [
    sample({ call: "W1AW", date: "2026-01-01", timeOn: "12:00" }),
    sample({ call: "JA1ABC", date: "2026-01-03", timeOn: "12:00" }),
  ],
  { ...DEFAULT_CABRILLO, contest: "CQ-WW-CW", dates: "all", startDate: "2026-01-02", endDate: "2026-01-02" },
  { callsign: "K9CJS", name: "CJ", grid: "EN52" },
);
assert.equal(everyDay.includes("W1AW"), true);
assert.equal(everyDay.includes("JA1ABC"), true);
assert.ok(cabrillo.indexOf("7074 CW") < cabrillo.indexOf("14074 DG"));
assert.equal(cabrillo.trimEnd().endsWith("END-OF-LOG:"), true);

console.log(`ok ${allEntities().length} entities, ${cases.length} callsigns`);

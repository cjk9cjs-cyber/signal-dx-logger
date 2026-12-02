export type QslFlag = "Y" | "N";

export type LotwSettings = {
  username: string;
  password: string;
  ownCall: string;
  tqslLocation: string;
  tqslCall: string;
  tqslPath: string;
  tqslPassword: string;
  lastQsl: string;
  lastQsoRx: string;
  uploadMode: "auto" | "manual";
};

export type EqslSettings = {
  username: string;
  password: string;
  qthNickname: string;
};

export type ClublogSettings = {
  email: string;
  password: string;
  callsign: string;
};

export type QrzSettings = {
  username: string;
  password: string;
  apiKey: string;
  stationCall: string;
};

export type Settings = {
  myCall: string;
  myGrid: string;
  myName: string;
  myState: string;
  myCountry: string;
  txPower: string;
  myRig: string;
  myAntenna: string;
  lotw: LotwSettings;
  eqsl: EqslSettings;
  clublog: ClublogSettings;
  qrz: QrzSettings;
};

export type Qso = {
  id: string;
  call: string;
  date: string;
  timeOn: string;
  timeOff: string;
  band: string;
  freq: number | null;
  mode: string;
  rstSent: string;
  rstRcvd: string;
  name: string;
  qth: string;
  grid: string;
  state: string;
  country: string;
  dxcc: number | null;
  continent: string;
  cqZone: number | null;
  ituZone: number | null;
  comment: string;
  qslSent: QslFlag;
  qslRcvd: QslFlag;
  lotwSent: QslFlag;
  lotwRcvd: QslFlag;
  eqslSent: QslFlag;
  eqslRcvd: QslFlag;
  clublogSent: QslFlag;
  qrzSent: QslFlag;
  txPower: string;
  myRig: string;
  antenna: string;
  iota: string;
  operator: string;
  myGrid: string;
  createdAt: number;
  updatedAt: number;
};

export type FormState = {
  call: string;
  date: string;
  timeOn: string;
  timeOff: string;
  dateLive: boolean;
  timeLive: boolean;
  band: string;
  freq: string;
  mode: string;
  rstSent: string;
  rstRcvd: string;
  name: string;
  qth: string;
  grid: string;
  state: string;
  country: string;
  dxcc: number | null;
  continent: string;
  cqZone: number | null;
  ituZone: number | null;
  comment: string;
  qslSent: boolean;
  qslRcvd: boolean;
  lotwSent: boolean;
  lotwRcvd: boolean;
  eqslSent: boolean;
  eqslRcvd: boolean;
  txPower: string;
  myRig: string;
  antenna: string;
  iota: string;
  operator: string;
  myGrid: string;
  countryTouched: boolean;
  stateTouched: boolean;
  autoName: string;
  autoQth: string;
  autoGrid: string;
  autoState: string;
  autoIota: string;
};

export type DxccHit = {
  id: number;
  name: string;
  continent: string;
  cq: number | null;
  itu: number | null;
  prefix: string;
};

export type FccHit = {
  name: string;
  qth: string;
  state: string;
  grid: string;
};

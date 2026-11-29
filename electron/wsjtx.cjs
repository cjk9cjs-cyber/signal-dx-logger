const MAGIC = 0xadbccbda;

class Reader {
  constructor(buffer) {
    this.buffer = buffer;
    this.offset = 12;
  }

  remaining() {
    return this.buffer.length - this.offset;
  }

  u32() {
    if (this.remaining() < 4) throw new Error("short");
    const value = this.buffer.readUInt32BE(this.offset);
    this.offset += 4;
    return value;
  }

  u64() {
    if (this.remaining() < 8) throw new Error("short");
    const value = this.buffer.readBigUInt64BE(this.offset);
    this.offset += 8;
    return value;
  }

  i64() {
    if (this.remaining() < 8) throw new Error("short");
    const value = this.buffer.readBigInt64BE(this.offset);
    this.offset += 8;
    return value;
  }

  utf8() {
    const length = this.u32();
    if (length === 0xffffffff) return "";
    if (length > 200_000 || this.remaining() < length) throw new Error("short");
    const value = this.buffer.toString("utf8", this.offset, this.offset + length);
    this.offset += length;
    return value;
  }

  qdatetime() {
    const julian = Number(this.i64());
    const ms = this.u32();
    if (this.remaining() < 1) throw new Error("short");
    this.offset += 1;
    const date = julianToDate(julian);
    if (!date) throw new Error("date");
    const hh = Math.floor(ms / 3_600_000);
    const mm = Math.floor((ms % 3_600_000) / 60_000);
    if (hh > 23 || mm > 59) throw new Error("time");
    const pad = (n) => String(n).padStart(2, "0");
    return { date, time: `${pad(hh)}:${pad(mm)}` };
  }
}

function julianToDate(jd) {
  if (!Number.isSafeInteger(jd) || jd < 2_400_000 || jd > 2_500_000) return "";
  let a = jd + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  a -= Math.floor((146097 * b) / 4);
  const c = Math.floor((4 * a + 3) / 1461);
  a -= Math.floor((1461 * c) / 4);
  const d = Math.floor((5 * a + 2) / 153);
  const day = a - Math.floor((153 * d + 2) / 5) + 1;
  const month = d + 3 - 12 * Math.floor(d / 10);
  const year = 100 * b + c - 4800 + Math.floor(d / 10);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

function parsePacket(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12 || buffer.length > 250_000) return null;
  if (buffer.readUInt32BE(0) !== MAGIC) return null;
  const type = buffer.readUInt32BE(8);
  const reader = new Reader(buffer);
  if (type === 0) {
    return { kind: "heartbeat", program: reader.utf8().slice(0, 40) };
  }
  if (type === 5) {
    const program = reader.utf8().slice(0, 40);
    const off = reader.qdatetime();
    const call = reader.utf8().slice(0, 32);
    const grid = reader.utf8().slice(0, 12);
    const freqHz = Number(reader.u64());
    const mode = reader.utf8().slice(0, 16);
    const rstSent = reader.utf8().slice(0, 8);
    const rstRcvd = reader.utf8().slice(0, 8);
    const txPower = reader.utf8().slice(0, 16);
    const comment = reader.utf8().slice(0, 200);
    const name = reader.utf8().slice(0, 40);
    const on = reader.remaining() >= 13 ? reader.qdatetime() : off;
    const operator = reader.remaining() >= 4 ? reader.utf8().slice(0, 32) : "";
    const myCall = reader.remaining() >= 4 ? reader.utf8().slice(0, 32) : "";
    const myGrid = reader.remaining() >= 4 ? reader.utf8().slice(0, 12) : "";
    if (!call) return null;
    return {
      kind: "qso",
      program,
      qso: {
        call,
        grid,
        freqHz: Number.isFinite(freqHz) ? freqHz : 0,
        mode,
        rstSent,
        rstRcvd,
        txPower,
        comment,
        name,
        date: on.date,
        timeOn: on.time,
        timeOff: off.time,
        operator,
        myCall,
        myGrid,
      },
    };
  }
  if (type === 12) {
    const program = reader.utf8().slice(0, 40);
    const adif = reader.utf8();
    if (!adif.includes("<")) return null;
    return { kind: "adif", program, adif };
  }
  return null;
}

module.exports = { parsePacket, julianToDate };

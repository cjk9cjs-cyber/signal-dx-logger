export type LogBridgeResult = {
  ok: boolean;
  message?: string;
  folder?: string;
  active?: { id: string; name: string };
  logs?: { id: string; name: string }[];
  settings?: unknown;
  qsos?: unknown[];
  legacy?: boolean;
  bytes?: number;
  file?: string;
  count?: number;
  enabled?: boolean;
  backupFolder?: string;
  custom?: boolean;
  keep?: number;
  error?: string;
  recent?: { file: string; id: string; name: string; when: string; bytes: number }[];
};

export type InboundStatus = {
  ok: boolean;
  message?: string;
  enabled?: boolean;
  receiveEnabled?: boolean;
  receivePort?: number;
  sendEnabled?: boolean;
  sendAddress?: string;
  sendPort?: number;
  port?: number;
  udpPort?: number;
  httpPort?: number;
  host?: string;
  listening?: boolean;
  udpListening?: boolean;
  httpListening?: boolean;
  error?: string;
  program?: string;
  added?: boolean;
};

export type UpdateStatus = {
  ok: boolean;
  message?: string;
  checkOnStartup?: boolean;
  checking?: boolean;
  downloading?: boolean;
  progress?: number;
  updateAvailable?: boolean;
  status?: string;
  notes?: string;
  version?: string;
  htmlUrl?: string;
  currentVersion?: string;
  releasesUrl?: string;
};

export type InboundEvent =
  | ({ kind: "status" } & InboundStatus)
  | ({ kind: "update" } & UpdateStatus)
  | { kind: "adif"; program: string; adif: string; requestId?: string }
  | { kind: "qso"; program: string; qso: import("../inboundLog.ts").RemoteQso; requestId?: string };

export type ApiResult = {
  ok: boolean;
  message: string;
  reply?: string;
  duplicate?: boolean;
  adif?: string;
  sentIds?: string[];
  locations?: string[];
  certificates?: { call: string; name: string; expires: string }[];
  path?: string;
  records?: {
    call: string;
    name: string;
    qth: string;
    state: string;
    grid: string;
    country: string;
    cqZone: number | null;
    ituZone: number | null;
    iota: string;
  }[];
};

declare global {
  interface Window {
    signalDx?: {
      service(path: string, body: unknown): Promise<ApiResult>;
      logs(action: string, payload?: unknown): Promise<LogBridgeResult>;
      updates(action: string, payload?: unknown): Promise<UpdateStatus>;
      inbound(action: string, payload?: unknown): Promise<InboundStatus>;
      onInbound(callback: (payload: InboundEvent) => void): () => void;
      onMenu(callback: (action: string) => void): () => void;
      layoutGet(): unknown;
      layoutSet(layout: unknown): boolean;
      onCloseCheck(callback: () => Promise<{ manual: boolean; unsent: number }> | { manual: boolean; unsent: number }): () => void;
      onCloseUpload(callback: () => Promise<{ ok: boolean }> | { ok: boolean }): () => void;
    };
  }
}

export async function postService(path: string, body: unknown): Promise<ApiResult> {
  const bridge = window.signalDx;
  if (!bridge) {
    return { ok: false, message: "Uploads run inside the Signal DX desktop app." };
  }
  try {
    const data = await bridge.service(path, body);
    if (!data || typeof data.message !== "string") throw new Error("bad");
    return data;
  } catch {
    return { ok: false, message: "The desktop app could not complete that request." };
  }
}

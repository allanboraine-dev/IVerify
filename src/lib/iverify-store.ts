import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  AuditReceipt,
  DEMO_SHARED_SECRET_HEX,
} from "./iverify-crypto";

export interface EnrolledDevice {
  deviceId: string;
  label: string;
  secretHex: string;
  lastAcceptedCounter: number;
  createdAt: string;
}

export interface OcraChallengeRecord {
  challengeCode: string;
  beneficiaryAccount: string;
  branchCode: string;
  amountCents: number;
  paymentRef: string;
  status: "PENDING" | "APPROVED" | "BLOCKED";
  createdAt: string;
}

export interface IverifyDbState {
  devices: EnrolledDevice[];
  challenges: OcraChallengeRecord[];
  auditLog: AuditReceipt[];
}

const DATA_DIR = path.join(process.cwd(), ".iverify-data");
const DB_PATH = path.join(DATA_DIR, "store.json");

const DEFAULT_STATE: IverifyDbState = {
  devices: [
    {
      deviceId: "demo-device-01",
      label: "African Bank Demo Authenticator",
      secretHex: DEMO_SHARED_SECRET_HEX,
      lastAcceptedCounter: -1,
      createdAt: new Date(0).toISOString(),
    },
  ],
  challenges: [],
  auditLog: [],
};

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return { url: url.replace(/\/$/, ""), key };
}

async function supabaseRest<T>(
  pathWithQuery: string,
  init: RequestInit = {}
): Promise<T | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${pathWithQuery}`, {
      ...init,
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok) return null;
    if (res.status === 204) return [] as unknown as T;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function readState(): Promise<IverifyDbState> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<IverifyDbState>;
    return {
      devices: parsed.devices ?? [...DEFAULT_STATE.devices],
      challenges: parsed.challenges ?? [],
      auditLog: parsed.auditLog ?? [],
    };
  } catch {
    return {
      devices: [...DEFAULT_STATE.devices],
      challenges: [],
      auditLog: [],
    };
  }
}

async function writeState(state: IverifyDbState): Promise<void> {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DB_PATH, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Ignore local filesystem write errors on read-only serverless environments (e.g. Vercel)
  }
}

export async function listDevices(): Promise<
  Array<Omit<EnrolledDevice, "secretHex">>
> {
  const rows = await supabaseRest<
    Array<{
      device_id: string;
      label: string;
      last_accepted_counter: number;
      created_at: string;
    }>
  >("iverify_devices?select=device_id,label,last_accepted_counter,created_at&order=created_at.asc");

  if (rows) {
    return rows.map((r) => ({
      deviceId: r.device_id,
      label: r.label,
      lastAcceptedCounter: r.last_accepted_counter,
      createdAt: r.created_at,
    }));
  }

  const state = await readState();
  return state.devices.map(({ secretHex: _secret, ...rest }) => rest);
}

export async function getDeviceById(
  deviceId: string
): Promise<EnrolledDevice | undefined> {
  const rows = await supabaseRest<
    Array<{
      device_id: string;
      label: string;
      secret_hex: string;
      last_accepted_counter: number;
      created_at: string;
    }>
  >(`iverify_devices?device_id=eq.${encodeURIComponent(deviceId)}&limit=1`);

  if (rows && rows.length > 0) {
    const r = rows[0];
    return {
      deviceId: r.device_id,
      label: r.label,
      secretHex: r.secret_hex,
      lastAcceptedCounter: r.last_accepted_counter,
      createdAt: r.created_at,
    };
  }

  const state = await readState();
  return state.devices.find((d) => d.deviceId === deviceId);
}

export async function enrollDevice(label: string): Promise<EnrolledDevice> {
  const deviceId = `dev-${crypto.randomBytes(6).toString("hex")}`;
  const secretHex = crypto.randomBytes(32).toString("hex");
  const cleanLabel = label.trim() || "IVerify Mobile Device";
  const createdAt = new Date().toISOString();

  const device: EnrolledDevice = {
    deviceId,
    label: cleanLabel,
    secretHex,
    lastAcceptedCounter: -1,
    createdAt,
  };

  await supabaseRest("iverify_devices", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      device_id: device.deviceId,
      label: device.label,
      secret_hex: device.secretHex,
      last_accepted_counter: device.lastAcceptedCounter,
      created_at: device.createdAt,
    }),
  });

  const state = await readState();
  state.devices.push(device);
  await writeState(state);
  return device;
}

export async function updateDeviceCounter(
  deviceId: string,
  counter: number
): Promise<void> {
  await supabaseRest(
    `iverify_devices?device_id=eq.${encodeURIComponent(deviceId)}&last_accepted_counter=lt.${counter}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ last_accepted_counter: counter }),
    }
  );

  const state = await readState();
  const device = state.devices.find((d) => d.deviceId === deviceId);
  if (device && counter > device.lastAcceptedCounter) {
    device.lastAcceptedCounter = counter;
    await writeState(state);
  }
}

export async function createChallenge(
  input: Omit<OcraChallengeRecord, "challengeCode" | "status" | "createdAt">
): Promise<OcraChallengeRecord> {
  const challengeCode = String(crypto.randomInt(100000, 999999));
  const createdAt = new Date().toISOString();
  const record: OcraChallengeRecord = {
    ...input,
    challengeCode,
    status: "PENDING",
    createdAt,
  };

  await supabaseRest("iverify_challenges", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      challenge_code: record.challengeCode,
      beneficiary_account: record.beneficiaryAccount,
      branch_code: record.branchCode,
      amount_cents: record.amountCents,
      payment_ref: record.paymentRef,
      status: record.status,
      created_at: record.createdAt,
    }),
  });

  const state = await readState();
  state.challenges.unshift(record);
  state.challenges = state.challenges.slice(0, 50);
  await writeState(state);
  return record;
}

export async function listChallenges(): Promise<OcraChallengeRecord[]> {
  const rows = await supabaseRest<
    Array<{
      challenge_code: string;
      beneficiary_account: string;
      branch_code: string;
      amount_cents: number;
      payment_ref: string;
      status: OcraChallengeRecord["status"];
      created_at: string;
    }>
  >("iverify_challenges?order=created_at.desc&limit=50");

  if (rows) {
    return rows.map((r) => ({
      challengeCode: r.challenge_code,
      beneficiaryAccount: r.beneficiary_account,
      branchCode: r.branch_code,
      amountCents: Number(r.amount_cents),
      paymentRef: r.payment_ref,
      status: r.status,
      createdAt: r.created_at,
    }));
  }

  const state = await readState();
  return state.challenges;
}

export async function updateChallengeStatus(
  challengeCode: string,
  status: OcraChallengeRecord["status"]
): Promise<void> {
  await supabaseRest(
    `iverify_challenges?challenge_code=eq.${encodeURIComponent(challengeCode)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ status }),
    }
  );

  const state = await readState();
  const challenge = state.challenges.find(
    (c) => c.challengeCode === challengeCode
  );
  if (challenge) {
    challenge.status = status;
    await writeState(state);
  }
}

export async function appendAuditReceipt(
  eventType: AuditReceipt["eventType"],
  summary: string
): Promise<AuditReceipt> {
  const state = await readState();
  const prevHash =
    state.auditLog.length > 0
      ? state.auditLog[0].hash
      : "0000000000000000000000000000000000000000000000000000000000000000";
  const id = `rcpt-${crypto.randomBytes(4).toString("hex")}`;
  const timestamp = new Date().toISOString();
  const hash = crypto
    .createHash("sha256")
    .update(`${id}|${timestamp}|${eventType}|${summary}|${prevHash}`)
    .digest("hex");

  const receipt: AuditReceipt = {
    id,
    timestamp,
    eventType,
    summary,
    prevHash,
    hash,
  };

  await supabaseRest("iverify_audit_log", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      id: receipt.id,
      timestamp: receipt.timestamp,
      event_type: receipt.eventType,
      summary: receipt.summary,
      prev_hash: receipt.prevHash,
      hash: receipt.hash,
    }),
  });

  state.auditLog.unshift(receipt);
  state.auditLog = state.auditLog.slice(0, 100);
  await writeState(state);
  return receipt;
}

export async function listAuditReceipts(): Promise<AuditReceipt[]> {
  const rows = await supabaseRest<
    Array<{
      id: string;
      timestamp: string;
      event_type: AuditReceipt["eventType"];
      summary: string;
      prev_hash: string;
      hash: string;
    }>
  >("iverify_audit_log?order=timestamp.desc&limit=100");

  if (rows) {
    return rows.map((r) => ({
      id: r.id,
      timestamp: r.timestamp,
      eventType: r.event_type,
      summary: r.summary,
      prevHash: r.prev_hash,
      hash: r.hash,
    }));
  }

  const state = await readState();
  return state.auditLog;
}

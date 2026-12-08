/**
 * IVerify — Isomorphic Web Crypto Engine (RFC 6238 TOTP + Payload-Bound OCRA)
 * Engineered by Boraine Tech (Pty) Ltd for African Bank Digital & Cyber Risk PoC.
 * Runs identically in Node.js (Next.js API / Vitest) and 100% offline in the browser.
 */

export const IVERIFY_ISSUER = "IVerify";

/**
 * Provisioned 256-bit demo device key (hex) shared between African Bank Portal & IVerify Authenticator.
 */
export const DEMO_SHARED_SECRET_HEX =
  "495665726966792d426f7261696e65546563682d464e422d506f432d32303236";

export interface TotpResult {
  code: string;
  counter: number;
  remainingSeconds: number;
  issuer: string;
}

export interface TotpVerifyOptions {
  timestampMs?: number;
  lastAcceptedCounter?: number;
  window?: number;
  stepSeconds?: number;
}

export interface TotpVerifyResult {
  valid: boolean;
  counter?: number;
  reason?: "INVALID_FORMAT" | "REPLAY_DETECTED" | "INVALID_CODE";
}

export interface OcraPayload {
  beneficiaryAccount: string;
  branchCode: string;
  amountCents: number;
  paymentRef: string;
  challengeCode: string;
}

export interface OcraVerifyResult {
  valid: boolean;
  expectedSignature: string;
  reason?: "PAYLOAD_TAMPER_DETECTED";
}

export interface AuditReceipt {
  id: string;
  timestamp: string;
  eventType:
    | "EFT_APPROVED"
    | "MITM_TAMPER_BLOCKED"
    | "CALL_VERIFIED"
    | "TOTP_VERIFIED";
  summary: string;
  prevHash: string;
  hash: string;
}

function getSubtle(): SubtleCrypto {
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error("Web Crypto API (crypto.subtle) is unavailable in this environment.");
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim().toLowerCase();
  if (clean.length % 2 !== 0) {
    throw new Error("Invalid hex string length.");
  }
  const buffer = new ArrayBuffer(clean.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < clean.length; i += 2) {
    bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function counterToBytes(counter: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(8);
  const view = new DataView(buffer);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);
  return new Uint8Array(buffer);
}

function dynamicTruncate(hmacBytes: Uint8Array, digits = 6): string {
  const offset = hmacBytes[hmacBytes.length - 1] & 0x0f;
  const binary =
    ((hmacBytes[offset] & 0x7f) << 24) |
    ((hmacBytes[offset + 1] & 0xff) << 16) |
    ((hmacBytes[offset + 2] & 0xff) << 8) |
    (hmacBytes[offset + 3] & 0xff);
  const otp = binary % 10 ** digits;
  return otp.toString().padStart(digits, "0");
}

async function hmacSign(
  algorithm: "SHA-1" | "SHA-256",
  secretHex: string,
  message: Uint8Array<ArrayBuffer>
): Promise<Uint8Array> {
  const subtle = getSubtle();
  const keyBytes = hexToBytes(secretHex);
  const key = await subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: { name: algorithm } },
    false,
    ["sign"]
  );
  const sig = await subtle.sign("HMAC", key, message);
  return new Uint8Array(sig);
}

/**
 * RFC 6238 Offline TOTP (30s rolling 6-digit code, HMAC-SHA1, issuer IVerify).
 */
export async function generateTOTP(
  secretHex: string,
  timestampMs: number = Date.now(),
  stepSeconds = 30
): Promise<TotpResult> {
  const epochSeconds = Math.floor(timestampMs / 1000);
  const counter = Math.floor(epochSeconds / stepSeconds);
  const remainingSeconds = stepSeconds - (epochSeconds % stepSeconds);

  const hmac = await hmacSign("SHA-1", secretHex, counterToBytes(counter));
  const code = dynamicTruncate(hmac, 6);

  return {
    code,
    counter,
    remainingSeconds,
    issuer: IVERIFY_ISSUER,
  };
}

/**
 * Verifies a 6-digit TOTP with ±1 window clock-drift tolerance and replay protection.
 */
export async function verifyTOTP(
  secretHex: string,
  token: string,
  options: TotpVerifyOptions = {}
): Promise<TotpVerifyResult> {
  const cleanToken = token.trim();
  if (!/^\d{6}$/.test(cleanToken)) {
    return { valid: false, reason: "INVALID_FORMAT" };
  }

  const timestampMs = options.timestampMs ?? Date.now();
  const stepSeconds = options.stepSeconds ?? 30;
  const window = options.window ?? 1;
  const currentCounter = Math.floor(Math.floor(timestampMs / 1000) / stepSeconds);

  for (let delta = -window; delta <= window; delta++) {
    const candidateCounter = currentCounter + delta;
    if (candidateCounter < 0) continue;

    const hmac = await hmacSign("SHA-1", secretHex, counterToBytes(candidateCounter));
    const expected = dynamicTruncate(hmac, 6);

    if (expected === cleanToken) {
      if (
        options.lastAcceptedCounter !== undefined &&
        candidateCounter <= options.lastAcceptedCounter
      ) {
        return {
          valid: false,
          counter: candidateCounter,
          reason: "REPLAY_DETECTED",
        };
      }
      return { valid: true, counter: candidateCounter };
    }
  }

  return { valid: false, reason: "INVALID_CODE" };
}

/**
 * Canonicalizes the EFT transaction payload so any 1-digit or R0.01 change alters the HMAC.
 */
export function canonicalizeOcraPayload(payload: OcraPayload): string {
  return [
    payload.beneficiaryAccount.trim(),
    payload.branchCode.trim(),
    String(Math.round(payload.amountCents)),
    payload.paymentRef.trim(),
    payload.challengeCode.trim(),
  ].join("|");
}

/**
 * Payload-Bound OCRA Transaction-Signing (HMAC-SHA256 -> deterministic 6-digit signature).
 */
export async function computeOcraSignature(
  secretHex: string,
  payload: OcraPayload
): Promise<string> {
  const canonical = canonicalizeOcraPayload(payload);
  const encoded = new TextEncoder().encode(canonical);
  const msgBuffer = new ArrayBuffer(encoded.byteLength);
  new Uint8Array(msgBuffer).set(encoded);

  const hmac = await hmacSign("SHA-256", secretHex, new Uint8Array(msgBuffer));
  return dynamicTruncate(hmac, 6);
}

/**
 * Verifies an offline OCRA signature against the live transaction payload.
 * Any alteration (even R0.01 or 1 account digit) fails with PAYLOAD_TAMPER_DETECTED.
 */
export async function verifyOcraSignature(
  secretHex: string,
  payload: OcraPayload,
  signature: string
): Promise<OcraVerifyResult> {
  const expectedSignature = await computeOcraSignature(secretHex, payload);
  if (signature.trim() === expectedSignature) {
    return { valid: true, expectedSignature };
  }
  return {
    valid: false,
    expectedSignature,
    reason: "PAYLOAD_TAMPER_DETECTED",
  };
}

/**
 * Generates a deterministic 6-digit IVerify Anti-Scam Call-Center verification badge.
 */
export async function generateCallVerificationCode(
  secretHex: string,
  callerId: string,
  timestampMs: number = Date.now()
): Promise<string> {
  const minuteBucket = Math.floor(timestampMs / 60000);
  const data = new TextEncoder().encode(`AFRICAN-BANK-CALL|${callerId.trim()}|${minuteBucket}`);
  const msgBuffer = new ArrayBuffer(data.byteLength);
  new Uint8Array(msgBuffer).set(data);
  const hmac = await hmacSign("SHA-256", secretHex, new Uint8Array(msgBuffer));
  return dynamicTruncate(hmac, 6);
}

/**
 * Creates a SHA-256 hash-chained tamper-evident audit receipt.
 */
export async function createAuditReceipt(
  prevHash: string,
  eventType: AuditReceipt["eventType"],
  summary: string
): Promise<AuditReceipt> {
  const subtle = getSubtle();
  const timestamp = new Date().toISOString();
  const id = `IVR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const raw = `${prevHash}|${id}|${timestamp}|${eventType}|${summary}`;
  const encoded = new TextEncoder().encode(raw);
  const digest = await subtle.digest("SHA-256", encoded);
  const hash = bytesToHex(digest);

  return {
    id,
    timestamp,
    eventType,
    summary,
    prevHash,
    hash,
  };
}

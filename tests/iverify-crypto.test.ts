import { describe, expect, it } from "vitest";
import {
  DEMO_SHARED_SECRET_HEX,
  computeOcraSignature,
  generateTOTP,
  verifyOcraSignature,
  verifyTOTP,
} from "../src/lib/iverify-crypto";

describe("IVerify Cryptographic Engine", () => {
  it("(a) generates 6-digit RFC 6238 TOTP and verifies within ±1 step clock drift", async () => {
    const baseTime = 1_765_000_000_000;
    const totp = await generateTOTP(DEMO_SHARED_SECRET_HEX, baseTime);

    expect(totp.code).toMatch(/^\d{6}$/);
    expect(totp.issuer).toBe("IVerify");

    // Exact step
    const exact = await verifyTOTP(DEMO_SHARED_SECRET_HEX, totp.code, {
      timestampMs: baseTime,
    });
    expect(exact.valid).toBe(true);

    // +1 step (30s later) should still be accepted within ±1 window
    const plusOneStep = await verifyTOTP(DEMO_SHARED_SECRET_HEX, totp.code, {
      timestampMs: baseTime + 30_000,
    });
    expect(plusOneStep.valid).toBe(true);

    // +2 steps (60s later) should be rejected
    const plusTwoSteps = await verifyTOTP(DEMO_SHARED_SECRET_HEX, totp.code, {
      timestampMs: baseTime + 60_000,
    });
    expect(plusTwoSteps.valid).toBe(false);
    expect(plusTwoSteps.reason).toBe("INVALID_CODE");
  });

  it("(b) rejects TOTP replay when counter <= lastAcceptedCounter", async () => {
    const baseTime = 1_765_000_000_000;
    const totp = await generateTOTP(DEMO_SHARED_SECRET_HEX, baseTime);

    const firstUse = await verifyTOTP(DEMO_SHARED_SECRET_HEX, totp.code, {
      timestampMs: baseTime,
    });
    expect(firstUse.valid).toBe(true);

    const replayAttempt = await verifyTOTP(DEMO_SHARED_SECRET_HEX, totp.code, {
      timestampMs: baseTime,
      lastAcceptedCounter: firstUse.counter,
    });
    expect(replayAttempt.valid).toBe(false);
    expect(replayAttempt.reason).toBe("REPLAY_DETECTED");
  });

  it("(c) computes and verifies deterministic 6-digit payload-bound OCRA signature", async () => {
    const payload = {
      beneficiaryAccount: "62849100482",
      branchCode: "250655",
      amountCents: 14500000, // R 145,000.00
      paymentRef: "INV-2026-8841",
      challengeCode: "4829",
    };

    const sig = await computeOcraSignature(DEMO_SHARED_SECRET_HEX, payload);
    expect(sig).toMatch(/^\d{6}$/);

    const verified = await verifyOcraSignature(DEMO_SHARED_SECRET_HEX, payload, sig);
    expect(verified.valid).toBe(true);
  });

  it("(d) rejects OCRA signature with PAYLOAD_TAMPER_DETECTED when amount changes by R0.01", async () => {
    const originalPayload = {
      beneficiaryAccount: "62849100482",
      branchCode: "250655",
      amountCents: 14500000, // R 145,000.00
      paymentRef: "INV-2026-8841",
      challengeCode: "4829",
    };

    const sig = await computeOcraSignature(DEMO_SHARED_SECRET_HEX, originalPayload);

    const tamperedPayload = {
      ...originalPayload,
      amountCents: 14500001, // R 145,000.01 (+R0.01)
    };

    const result = await verifyOcraSignature(
      DEMO_SHARED_SECRET_HEX,
      tamperedPayload,
      sig
    );
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("PAYLOAD_TAMPER_DETECTED");
  });
});

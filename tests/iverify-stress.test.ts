import { describe, expect, it } from "vitest";
import {
  computeOcraSignature,
  DEMO_SHARED_SECRET_HEX,
  generateTOTP,
  verifyOcraSignature,
  verifyTOTP,
} from "../src/lib/iverify-crypto";
import {
  appendAuditReceipt,
  createChallenge,
  enrollDevice,
} from "../src/lib/iverify-store";

describe("IVerify stress test", () => {
  it("handles 200 concurrent TOTP generations and verifications + replay blocking", async () => {
    const now = Date.now();
    const generated = await Promise.all(
      Array.from({ length: 200 }, (_, i) =>
        generateTOTP(DEMO_SHARED_SECRET_HEX, now + i * 30_000)
      )
    );
    expect(generated).toHaveLength(200);

    const verified = await Promise.all(
      generated.map((g, i) =>
        verifyTOTP(DEMO_SHARED_SECRET_HEX, g.code, {
          timestampMs: now + i * 30_000,
          lastAcceptedCounter: g.counter - 1,
        })
      )
    );
    expect(verified.every((v) => v.valid)).toBe(true);

    // Replay attack check on all 200 codes
    const replays = await Promise.all(
      generated.map((g, i) =>
        verifyTOTP(DEMO_SHARED_SECRET_HEX, g.code, {
          timestampMs: now + i * 30_000,
          lastAcceptedCounter: g.counter,
        })
      )
    );
    expect(replays.every((r) => !r.valid && r.reason === "REPLAY_DETECTED")).toBe(
      true
    );
  });

  it("handles 200 concurrent OCRA signatures and detects 100% of MITM tampers", async () => {
    const payloads = Array.from({ length: 200 }, (_, i) => ({
      beneficiaryAccount: `6200000${1000 + i}`,
      branchCode: "430000",
      amountCents: (i + 1) * 10_000,
      paymentRef: `AB-STRESS-${i}`,
      challengeCode: String(100000 + i),
    }));

    const sigs = await Promise.all(
      payloads.map((p) => computeOcraSignature(DEMO_SHARED_SECRET_HEX, p))
    );

    const validChecks = await Promise.all(
      payloads.map((p, i) =>
        verifyOcraSignature(DEMO_SHARED_SECRET_HEX, p, sigs[i])
      )
    );
    expect(validChecks.every((c) => c.valid)).toBe(true);

    const tamperChecks = await Promise.all(
      payloads.map((p, i) =>
        verifyOcraSignature(
          DEMO_SHARED_SECRET_HEX,
          { ...p, amountCents: p.amountCents + 1 },
          sigs[i]
        )
      )
    );
    expect(
      tamperChecks.every((c) => !c.valid && c.reason === "PAYLOAD_TAMPER_DETECTED")
    ).toBe(true);
  });

  it("handles burst device enrollment, challenge creation, and audit receipts", async () => {
    const devices = await Promise.all(
      Array.from({ length: 10 }, (_, i) => enrollDevice(`Stress-Device-${i}`))
    );
    expect(new Set(devices.map((d) => d.deviceId)).size).toBe(10);

    const challenges = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        createChallenge({
          beneficiaryAccount: `6200000${i}`,
          branchCode: "430000",
          amountCents: 50_000,
          paymentRef: `BURST-${i}`,
        })
      )
    );
    expect(challenges.every((c) => c.status === "PENDING")).toBe(true);

    const receipt = await appendAuditReceipt(
      "EFT_APPROVED",
      "Stress test burst completed"
    );
    expect(receipt.hash).toHaveLength(64);
  });
});

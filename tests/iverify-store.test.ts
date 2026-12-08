import { describe, expect, it } from "vitest";
import {
  appendAuditReceipt,
  createChallenge,
  enrollDevice,
  getDeviceById,
} from "../src/lib/iverify-store";
import { computeOcraSignature, verifyOcraSignature } from "../src/lib/iverify-crypto";

describe("iverify-store", () => {
  it("enrolls a new device with a unique 256-bit secretHex", async () => {
    const device = await enrollDevice("Test Phone");
    expect(device.deviceId).toMatch(/^dev-/);
    expect(device.secretHex).toHaveLength(64);
    const fetched = await getDeviceById(device.deviceId);
    expect(fetched?.label).toBe("Test Phone");
  });

  it("creates a challenge and verifies OCRA signature with enrolled device", async () => {
    const device = await enrollDevice("OCRA Test Phone");
    const challenge = await createChallenge({
      beneficiaryAccount: "62012345678",
      branchCode: "250655",
      amountCents: 150000,
      paymentRef: "INV-2026-01",
    });
    expect(challenge.status).toBe("PENDING");
    expect(challenge.challengeCode).toHaveLength(6);

    const sig = await computeOcraSignature(device.secretHex, {
      beneficiaryAccount: challenge.beneficiaryAccount,
      branchCode: challenge.branchCode,
      amountCents: challenge.amountCents,
      paymentRef: challenge.paymentRef,
      challengeCode: challenge.challengeCode,
    });
    const verified = await verifyOcraSignature(
      device.secretHex,
      {
        beneficiaryAccount: challenge.beneficiaryAccount,
        branchCode: challenge.branchCode,
        amountCents: challenge.amountCents,
        paymentRef: challenge.paymentRef,
        challengeCode: challenge.challengeCode,
      },
      sig
    );
    expect(verified.valid).toBe(true);
  });

  it("appends hash-chained audit receipts", async () => {
    const r1 = await appendAuditReceipt("TOTP_VERIFIED", "First event");
    const r2 = await appendAuditReceipt("EFT_APPROVED", "Second event");
    expect(r2.prevHash).toBe(r1.hash);
  });
});

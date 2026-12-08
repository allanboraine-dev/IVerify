import { NextResponse } from "next/server";
import {
  OcraPayload,
  generateCallVerificationCode,
  verifyOcraSignature,
  verifyTOTP,
} from "@/lib/iverify-crypto";
import { guardApiRequest } from "@/lib/iverify-auth";
import {
  appendAuditReceipt,
  getDeviceById,
  updateChallengeStatus,
  updateDeviceCounter,
} from "@/lib/iverify-store";

export async function POST(request: Request) {
  const blocked = guardApiRequest(request, "verify", 30, 60_000);
  if (blocked) return blocked;

  try {
    const body = (await request.json()) as {
      mode?: "totp" | "ocra" | "call-badge";
      deviceId?: string;
      code?: string;
      payload?: OcraPayload;
    };

    const deviceId = body.deviceId ?? "demo-device-01";
    const device = await getDeviceById(deviceId);
    if (!device) {
      return NextResponse.json(
        { error: "Unknown deviceId" },
        { status: 404 }
      );
    }

    if (body.mode === "call-badge") {
      const callCode = await generateCallVerificationCode(
        device.secretHex,
        "087 575 9404"
      );
      return NextResponse.json({ callCode });
    }

    if (!body.code) {
      return NextResponse.json(
        { error: "Missing verification code" },
        { status: 400 }
      );
    }

    if (body.mode === "ocra") {
      if (!body.payload) {
        return NextResponse.json(
          { error: "Missing OCRA payload" },
          { status: 400 }
        );
      }
      const result = await verifyOcraSignature(
        device.secretHex,
        body.payload,
        body.code
      );
      if (result.valid) {
        await updateChallengeStatus(body.payload.challengeCode, "APPROVED");
        const receipt = await appendAuditReceipt(
          "EFT_APPROVED",
          `OCRA EFT approved for ${body.payload.paymentRef} (${device.deviceId})`
        );
        return NextResponse.json({ valid: true, receipt });
      } else {
        await updateChallengeStatus(body.payload.challengeCode, "BLOCKED");
        const receipt = await appendAuditReceipt(
          "MITM_TAMPER_BLOCKED",
          `OCRA mismatch for ${body.payload.paymentRef} (${device.deviceId})`
        );
        return NextResponse.json(
          { valid: false, reason: result.reason, receipt },
          { status: 403 }
        );
      }
    }

    const totpResult = await verifyTOTP(device.secretHex, body.code, {
      lastAcceptedCounter: device.lastAcceptedCounter,
    });

    if (totpResult.valid && typeof totpResult.counter === "number") {
      await updateDeviceCounter(device.deviceId, totpResult.counter);
      const receipt = await appendAuditReceipt(
        "TOTP_VERIFIED",
        `TOTP verified for ${device.deviceId} at counter ${totpResult.counter}`
      );
      return NextResponse.json({
        valid: true,
        counter: totpResult.counter,
        receipt,
      });
    }

    return NextResponse.json(
      { valid: false, reason: totpResult.reason ?? "INVALID_CODE" },
      { status: 403 }
    );
  } catch {
    return NextResponse.json(
      { error: "Verification failed" },
      { status: 500 }
    );
  }
}

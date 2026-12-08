import crypto from "crypto";
import { NextResponse } from "next/server";
import { enrollDevice, listDevices } from "@/lib/iverify-store";
import { IVERIFY_ISSUER } from "@/lib/iverify-crypto";
import { guardApiRequest } from "@/lib/iverify-auth";

interface ProvisioningEntry {
  deviceId: string;
  label: string;
  secretHex: string;
  expiresAt: number;
}

const provisioningTokens = new Map<string, ProvisioningEntry>();

export async function GET() {
  const devices = await listDevices();
  return NextResponse.json({ devices });
}

export async function POST(request: Request) {
  const blocked = guardApiRequest(request, "enroll", 15, 60_000);
  if (blocked) return blocked;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      label?: string;
    };
    const device = await enrollDevice(body.label ?? "IVerify Mobile Device");

    const token = `prov-${crypto.randomBytes(16).toString("hex")}`;
    provisioningTokens.set(token, {
      deviceId: device.deviceId,
      label: device.label,
      secretHex: device.secretHex,
      expiresAt: Date.now() + 5 * 60_000,
    });

    return NextResponse.json(
      {
        device: {
          deviceId: device.deviceId,
          label: device.label,
          createdAt: device.createdAt,
        },
        provisioning: {
          issuer: IVERIFY_ISSUER,
          token,
          expiresInSeconds: 300,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to enroll device" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const blocked = guardApiRequest(request, "enroll-claim", 20, 60_000);
  if (blocked) return blocked;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      token?: string;
    };
    if (!body.token) {
      return NextResponse.json(
        { error: "Missing provisioning token" },
        { status: 400 }
      );
    }

    const entry = provisioningTokens.get(body.token);
    provisioningTokens.delete(body.token); // One-time use

    if (!entry || Date.now() > entry.expiresAt) {
      return NextResponse.json(
        { error: "Provisioning token is invalid or expired" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      deviceId: entry.deviceId,
      label: entry.label,
      secretHex: entry.secretHex,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to claim provisioning token" },
      { status: 500 }
    );
  }
}

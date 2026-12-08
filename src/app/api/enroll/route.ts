import { NextResponse } from "next/server";
import { enrollDevice, listDevices } from "@/lib/iverify-store";
import { IVERIFY_ISSUER } from "@/lib/iverify-crypto";

export async function GET() {
  const devices = await listDevices();
  return NextResponse.json({ devices });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      label?: string;
    };
    const device = await enrollDevice(body.label ?? "IVerify Mobile Device");
    return NextResponse.json(
      {
        device: {
          deviceId: device.deviceId,
          label: device.label,
          createdAt: device.createdAt,
        },
        provisioning: {
          issuer: IVERIFY_ISSUER,
          secretHex: device.secretHex,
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

import { NextResponse } from "next/server";
import { createChallenge, listChallenges } from "@/lib/iverify-store";

export async function GET() {
  const challenges = await listChallenges();
  return NextResponse.json({ challenges });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      beneficiaryAccount?: string;
      branchCode?: string;
      amountCents?: number;
      paymentRef?: string;
    };

    if (
      !body.beneficiaryAccount ||
      !body.branchCode ||
      typeof body.amountCents !== "number" ||
      body.amountCents <= 0 ||
      !body.paymentRef
    ) {
      return NextResponse.json(
        { error: "Missing or invalid EFT payload fields" },
        { status: 400 }
      );
    }

    const challenge = await createChallenge({
      beneficiaryAccount: body.beneficiaryAccount,
      branchCode: body.branchCode,
      amountCents: body.amountCents,
      paymentRef: body.paymentRef,
    });

    return NextResponse.json({ challenge }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create challenge" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { listAuditReceipts } from "@/lib/iverify-store";

export async function GET() {
  const auditLog = await listAuditReceipts();
  return NextResponse.json({ auditLog });
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  WifiOff,
  Lock,
  PlusCircle,
  X,
  Copy,
  Check,
} from "lucide-react";
import { IverifyLogo } from "@/components/IverifyLogo";
import {
  AuditReceipt,
  createAuditReceipt,
} from "@/lib/iverify-crypto";

const GENESIS_HASH = "0000000000000000000000000000000000000000000000000000000000000000";

export default function PortalPage() {
  const [beneficiaryAccount, setBeneficiaryAccount] = useState("62849100482");
  const [branchCode, setBranchCode] = useState("250655");
  const [amountRand, setAmountRand] = useState("145000.00");
  const [paymentRef, setPaymentRef] = useState("INV-2026-8841");
  const [challengeCode, setChallengeCode] = useState("4829");
  const [ocraInput, setOcraInput] = useState("");
  const [simulateTamper, setSimulateTamper] = useState(false);

  const [txStatus, setTxStatus] = useState<
    | { type: "idle" }
    | { type: "approved"; message: string }
    | { type: "rejected"; message: string }
  >({ type: "idle" });

  const [callCode, setCallCode] = useState("------");
  const [receipts, setReceipts] = useState<AuditReceipt[]>([]);

  // Device Enrollment Demo state
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrollLabel, setEnrollLabel] = useState("Customer iPhone 16");
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrolledDevice, setEnrolledDevice] = useState<{
    deviceId: string;
    label: string;
    provisioningToken: string;
  } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const activeDeviceId = enrolledDevice?.deviceId ?? "demo-device-01";

  useEffect(() => {
    let active = true;
    const refreshCallCode = async () => {
      try {
        const res = await fetch("/api/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "call-badge",
            deviceId: activeDeviceId,
          }),
        });
        const data = await res.json();
        if (active && res.ok && data.callCode) {
          setCallCode(data.callCode);
        }
      } catch {
        // Ignore transient network errors
      }
    };
    refreshCallCode();
    const timer = setInterval(refreshCallCode, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [activeDeviceId]);

  const regenerateChallenge = () => {
    const next = Math.floor(1000 + Math.random() * 9000).toString();
    setChallengeCode(next);
    setTxStatus({ type: "idle" });
  };

  const appendReceipt = async (
    eventType: AuditReceipt["eventType"],
    summary: string
  ) => {
    const prevHash = receipts.length > 0 ? receipts[0].hash : GENESIS_HASH;
    const receipt = await createAuditReceipt(prevHash, eventType, summary);
    setReceipts((prev) => [receipt, ...prev].slice(0, 6));
  };

  const handleVerifyEft = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCents = Math.round(parseFloat(amountRand || "0") * 100);

    // If MITM Tamper Simulation is active, silently alter the payload before verification
    const effectivePayload = simulateTamper
      ? {
          beneficiaryAccount: beneficiaryAccount.slice(0, -1) + "9",
          branchCode,
          amountCents: parsedCents + 1, // +R0.01 silent tamper
          paymentRef,
          challengeCode,
        }
      : {
          beneficiaryAccount,
          branchCode,
          amountCents: parsedCents,
          paymentRef,
          challengeCode,
        };

    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "ocra",
        deviceId: activeDeviceId,
        code: ocraInput,
        payload: effectivePayload,
      }),
    });
    const result = (await res.json()) as {
      valid?: boolean;
      reason?: string;
    };

    if (result.valid) {
      const msg = `EFT Approved: R ${Number(amountRand).toLocaleString("en-ZA", {
        minimumFractionDigits: 2,
      })} to Acc ${beneficiaryAccount} (Ref: ${paymentRef})`;
      setTxStatus({ type: "approved", message: msg });
      await appendReceipt("EFT_APPROVED", msg);
    } else {
      const reason = simulateTamper
        ? "PAYLOAD_TAMPER_DETECTED: MITM altered beneficiary account / amount (+R0.01)!"
        : "PAYLOAD_TAMPER_DETECTED: OCRA signature mismatch for this transaction payload.";
      setTxStatus({ type: "rejected", message: reason });
      await appendReceipt("MITM_TAMPER_BLOCKED", reason);
    }
  };

  const handleLogCallBadge = async () => {
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "call-badge",
          deviceId: activeDeviceId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.callCode) {
        setCallCode(data.callCode);
        await appendReceipt(
          "CALL_VERIFIED",
          `African Bank Fraud & Risk (0861 111 011) verified with IVerify badge ${data.callCode}`
        );
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleEnrollDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrolling(true);
    setEnrollError(null);
    try {
      const res = await fetch("/api/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: enrollLabel }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to enroll device");
      }
      setEnrolledDevice({
        deviceId: data.device.deviceId,
        label: data.device.label,
        provisioningToken: data.provisioning.token,
      });
      setTxStatus({ type: "idle" });
    } catch (err) {
      setEnrollError(err instanceof Error ? err.message : "Enrollment failed");
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top African Bank-inspired Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <IverifyLogo size={36} />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg text-slate-900">IVerify</span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#00AAAD]/10 text-[#00AAAD]">
                  African Bank Business EFT Portal
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Boraine Tech Proof-of-Concept for African Bank Digital &amp; Cyber Risk
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowEnrollModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              <PlusCircle className="w-4 h-4 text-[#00AAAD]" />
              <span>
                {enrolledDevice
                  ? `Enrolled: ${enrolledDevice.label}`
                  : "Enroll Device"}
              </span>
            </button>
            <Link
              href={
                enrolledDevice
                  ? `/authenticator?provision=${encodeURIComponent(
                      enrolledDevice.provisioningToken
                    )}`
                  : "/authenticator"
              }
              target="_blank"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#090D16] text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              <Smartphone className="w-4 h-4 text-[#00AAAD]" />
              <span>Open IVerify Authenticator (Screen B)</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-6">
        {/* Smart inContact Timeout Banner */}
        <div className="rounded-xl bg-amber-50 border border-[#FF9900]/40 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <WifiOff className="w-5 h-5 text-[#FF9900] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Smart inContact Push Timed Out (Zero Signal / Roaming)
              </h2>
              <p className="text-xs text-slate-600">
                Customer device unreachable via mobile data. Falling back to{" "}
                <strong>IVerify Offline OCRA</strong> cryptographic signature.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FF9900]/15 text-amber-800">
            Offline Fallback Active
          </span>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Scenario 1 & 2: EFT Payment + MITM Tamper */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h1 className="text-lg font-bold text-slate-900">
                  Business EFT Payment Authorization
                </h1>
                <p className="text-xs text-slate-500">
                  Scenario 1 (Offline OCRA) &amp; Scenario 2 (Live MITM Tamper Block)
                </p>
              </div>

              {/* MITM Tamper Toggle */}
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100">
                <input
                  type="checkbox"
                  checked={simulateTamper}
                  onChange={(e) => {
                    setSimulateTamper(e.target.checked);
                    setTxStatus({ type: "idle" });
                  }}
                  className="accent-red-600 w-4 h-4"
                />
                <span className="text-xs font-semibold text-slate-700">
                  Simulate Account/Amount Tamper
                </span>
              </label>
            </div>

            {simulateTamper && (
              <div className="mb-4 rounded-lg bg-red-50 border border-red-200 p-3 flex items-center gap-2.5 text-xs text-red-800">
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                <span>
                  <strong>MITM Attack Active:</strong> Beneficiary account &amp; amount (+R0.01)
                  will be silently altered before verification.
                </span>
              </div>
            )}

            <form onSubmit={handleVerifyEft} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Beneficiary Account
                  </label>
                  <input
                    type="text"
                    value={beneficiaryAccount}
                    onChange={(e) => setBeneficiaryAccount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#00AAAD]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Branch Code
                  </label>
                  <input
                    type="text"
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#00AAAD]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Amount (ZAR)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={amountRand}
                    onChange={(e) => setAmountRand(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#00AAAD]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Reference
                  </label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#00AAAD]"
                    required
                  />
                </div>
              </div>

              {/* Challenge & Signature Box */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 grid sm:grid-cols-2 gap-4 items-center">
                <div>
                  <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    4-Digit OCRA Challenge
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-2xl font-bold font-mono tracking-widest text-[#00AAAD]">
                      {challengeCode}
                    </span>
                    <button
                      type="button"
                      onClick={regenerateChallenge}
                      className="p-1.5 rounded-md border border-slate-300 bg-white text-slate-600 hover:text-slate-900"
                      title="New Challenge"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Enter this challenge + account + amount in IVerify Authenticator.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    6-Digit IVerify Offline OCRA Signature
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      placeholder="e.g. 491028"
                      value={ocraInput}
                      onChange={(e) => setOcraInput(e.target.value.replace(/\D/g, ""))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-[#00AAAD]"
                      required
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#00AAAD] hover:bg-[#009497] text-white text-sm font-semibold whitespace-nowrap transition-colors"
                    >
                      Verify &amp; Release
                    </button>
                  </div>
                </div>
              </div>
            </form>

            {txStatus.type !== "idle" && (
              <div
                className={`mt-4 rounded-xl p-4 flex items-start gap-3 border ${
                  txStatus.type === "approved"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-900"
                }`}
              >
                {txStatus.type === "approved" ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                )}
                <div className="text-xs sm:text-sm font-medium">{txStatus.message}</div>
              </div>
            )}
          </div>

          {/* Scenario 3: Anti-Scam African Bank Call-Center Verification */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <div className="w-9 h-9 rounded-lg bg-[#00AAAD]/10 flex items-center justify-center text-[#00AAAD]">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Anti-Scam Call Verification
                  </h2>
                  <p className="text-[11px] text-slate-500">Scenario 3 • Voice-Phishing Defense</p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                When African Bank Fraud &amp; Risk (<strong>0861 111 011</strong>) calls a customer, both
                parties see the exact same 6-digit <strong>IVerify</strong> cryptographic badge.
              </p>

              <div className="rounded-xl bg-[#090D16] text-white p-4 text-center mb-4">
                <div className="text-[11px] uppercase tracking-wider text-slate-400 mb-1">
                  Verified African Bank Caller Badge
                </div>
                <div className="text-3xl font-bold font-mono tracking-[0.2em] text-[#00AAAD]">
                  {callCode}
                </div>
                <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>087 575 9404 • Authenticated</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogCallBadge}
              className="w-full py-2.5 rounded-lg border border-[#00AAAD] text-[#00AAAD] hover:bg-[#00AAAD]/5 text-xs font-semibold transition-colors"
            >
              Issue &amp; Log Call Verification Badge
            </button>
          </div>
        </div>

        {/* Tamper-Evident Audit Strip */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#00AAAD]" />
              <h2 className="text-sm font-bold text-slate-900">
                Tamper-Evident SHA-256 Hash-Chained Audit Strip
              </h2>
            </div>
            <span className="text-xs text-slate-500">{receipts.length} receipt(s)</span>
          </div>

          {receipts.length === 0 ? (
            <p className="text-xs text-slate-500">
              No receipts yet. Verify an EFT or issue a Call Verification Badge above to append a
              SHA-256 chained receipt.
            </p>
          ) : (
            <div className="space-y-2.5">
              {receipts.map((r) => (
                <div
                  key={r.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-800">{r.id}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          r.eventType === "MITM_TAMPER_BLOCKED"
                            ? "bg-red-100 text-red-700"
                            : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {r.eventType}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{r.summary}</p>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500 sm:text-right">
                    <div>SHA256: {r.hash.slice(0, 18)}...</div>
                    <div>PREV: {r.prevHash.slice(0, 12)}...</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Device Enrollment Demo Modal */}
      {showEnrollModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#00AAAD]" />
                <h2 className="text-base font-bold text-slate-900">
                  Customer Device Enrollment
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowEnrollModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Calls <code className="font-mono bg-slate-100 px-1 rounded">POST /api/enroll</code>{" "}
              to generate a unique <code className="font-mono bg-slate-100 px-1 rounded">deviceId</code>{" "}
              and 256-bit <code className="font-mono bg-slate-100 px-1 rounded">secretHex</code>{" "}
              for offline TOTP &amp; OCRA signing.
            </p>

            <form onSubmit={handleEnrollDevice} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Device Label
                </label>
                <input
                  type="text"
                  value={enrollLabel}
                  onChange={(e) => setEnrollLabel(e.target.value)}
                  placeholder="e.g. Customer iPhone 16"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00AAAD]"
                />
              </div>

              {enrollError && (
                <p className="text-xs text-red-600 font-medium">{enrollError}</p>
              )}

              <button
                type="submit"
                disabled={enrolling}
                className="w-full py-2.5 rounded-lg bg-[#00AAAD] hover:bg-[#009497] disabled:opacity-60 text-white text-xs font-bold transition-colors"
              >
                {enrolling ? "Enrolling Device..." : "Generate Device & Secret"}
              </button>
            </form>

            {enrolledDevice && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500">Device ID</span>
                  <span className="font-mono font-bold text-slate-900">
                    {enrolledDevice.deviceId}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500">Label</span>
                  <span className="font-medium text-slate-800">
                    {enrolledDevice.label}
                  </span>
                </div>
                <div className="text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-500">
                      One-Time Provisioning Token
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(
                          enrolledDevice.provisioningToken
                        );
                        setCopiedSecret(true);
                        setTimeout(() => setCopiedSecret(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 text-[#00AAAD] hover:underline font-semibold"
                    >
                      {copiedSecret ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="font-mono text-[11px] bg-white border border-slate-200 rounded p-2 break-all text-slate-700">
                    {enrolledDevice.provisioningToken}
                  </div>
                </div>

                <Link
                  href={`/authenticator?provision=${encodeURIComponent(
                    enrolledDevice.provisioningToken
                  )}`}
                  target="_blank"
                  className="block w-full text-center py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                >
                  Provision in Authenticator (Screen B) →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

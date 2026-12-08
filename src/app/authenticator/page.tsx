"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Plane,
  PhoneIncoming,
  ShieldCheck,
  Wifi,
  WifiOff,
  Building2,
  KeyRound,
} from "lucide-react";
import { IverifyLogo } from "@/components/IverifyLogo";
import {
  DEMO_SHARED_SECRET_HEX,
  computeOcraSignature,
  generateCallVerificationCode,
  generateTOTP,
} from "@/lib/iverify-crypto";

export default function AuthenticatorPage() {
  const [airplaneMode, setAirplaneMode] = useState(true);
  const [totpCode, setTotpCode] = useState("------");
  const [remaining, setRemaining] = useState(30);
  const [copiedTotp, setCopiedTotp] = useState(false);

  // Offline OCRA Signer state
  const [challengeCode, setChallengeCode] = useState("4829");
  const [beneficiaryAccount, setBeneficiaryAccount] = useState("62849100482");
  const [branchCode, setBranchCode] = useState("250655");
  const [amountRand, setAmountRand] = useState("145000.00");
  const [paymentRef, setPaymentRef] = useState("INV-2026-8841");
  const [ocraSignature, setOcraSignature] = useState("------");
  const [copiedOcra, setCopiedOcra] = useState(false);

  // Incoming African Bank Call Verification state
  const [callBadge, setCallBadge] = useState("------");

  // Enrolled device provisioning state (defaults to demo-device-01)
  const [provisionedDevice, setProvisionedDevice] = useState<{
    deviceId: string;
    label: string;
    secretHex: string;
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const provisionToken = params.get("provision");

    if (provisionToken) {
      window.history.replaceState({}, "", "/authenticator");
      fetch("/api/enroll", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: provisionToken }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.deviceId && data?.secretHex) {
            const next = {
              deviceId: data.deviceId,
              label: data.label || "IVerify Mobile Device",
              secretHex: data.secretHex,
            };
            setProvisionedDevice(next);
            try {
              sessionStorage.setItem(
                "iverify_enrolled_device",
                JSON.stringify(next)
              );
            } catch {
              // Ignore storage errors
            }
          }
        })
        .catch(() => {
          // Ignore network errors
        });
    } else {
      try {
        const saved = sessionStorage.getItem("iverify_enrolled_device");
        if (saved) {
          setProvisionedDevice(JSON.parse(saved));
        }
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const activeSecretHex =
    provisionedDevice?.secretHex ?? DEMO_SHARED_SECRET_HEX;

  // Live 30s TOTP & Call Badge loop (100% local crypto.subtle)
  useEffect(() => {
    let active = true;
    const tick = async () => {
      const res = await generateTOTP(activeSecretHex);
      const badge = await generateCallVerificationCode(
        activeSecretHex,
        "087 575 9404"
      );
      if (active) {
        setTotpCode(res.code);
        setRemaining(res.remainingSeconds);
        setCallBadge(badge);
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [activeSecretHex]);

  // Recompute OCRA signature deterministically whenever inputs change
  useEffect(() => {
    let active = true;
    const compute = async () => {
      if (!/^\d{4}$/.test(challengeCode.trim())) {
        if (active) setOcraSignature("------");
        return;
      }
      const amountCents = Math.round(parseFloat(amountRand || "0") * 100);
      const sig = await computeOcraSignature(activeSecretHex, {
        beneficiaryAccount,
        branchCode,
        amountCents,
        paymentRef,
        challengeCode,
      });
      if (active) setOcraSignature(sig);
    };
    compute();
    return () => {
      active = false;
    };
  }, [
    activeSecretHex,
    challengeCode,
    beneficiaryAccount,
    branchCode,
    amountRand,
    paymentRef,
  ]);

  const copyText = async (text: string, which: "totp" | "ocra") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "totp") {
        setCopiedTotp(true);
        setTimeout(() => setCopiedTotp(false), 1500);
      } else {
        setCopiedOcra(true);
        setTimeout(() => setCopiedOcra(false), 1500);
      }
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  // SVG countdown ring geometry
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const progress = (remaining / 30) * circumference;

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col items-center py-6 px-4">
      {/* Active Provisioned Device Banner */}
      <div className="w-full max-w-md mb-3 px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-2 text-slate-300">
          <KeyRound className="w-3.5 h-3.5 text-[#00AAAD]" />
          <span>
            Device:{" "}
            <strong className="text-white">
              {provisionedDevice ? provisionedDevice.label : "demo-device-01"}
            </strong>
          </span>
          {provisionedDevice && (
            <span className="font-mono text-slate-400">
              ({provisionedDevice.deviceId})
            </span>
          )}
        </div>
        {provisionedDevice && (
          <button
            type="button"
            onClick={() => {
              setProvisionedDevice(null);
              try {
                sessionStorage.removeItem("iverify_enrolled_device");
              } catch {
                // Ignore storage errors
              }
            }}
            className="text-[#00AAAD] hover:underline font-semibold"
          >
            Reset to Demo
          </button>
        )}
      </div>

      {/* Top Bar */}
      <div className="w-full max-w-md flex items-center justify-between mb-4">
        <Link
          href="/portal"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <Building2 className="w-3.5 h-3.5 text-[#00AAAD]" />
          <span>African Bank Portal (Screen A)</span>
        </Link>

        {/* Airplane Mode / Offline Simulator Toggle */}
        <button
          type="button"
          onClick={() => setAirplaneMode((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
            airplaneMode
              ? "bg-amber-500/15 border-[#FF9900]/50 text-[#FF9900]"
              : "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
          }`}
        >
          {airplaneMode ? (
            <>
              <Plane className="w-3.5 h-3.5" />
              <span>Airplane Mode: ON (0 Network)</span>
            </>
          ) : (
            <>
              <Wifi className="w-3.5 h-3.5" />
              <span>Online Mode</span>
            </>
          )}
        </button>
      </div>

      {/* Mobile Device Frame */}
      <div className="w-full max-w-md rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl overflow-hidden">
        {/* App Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <IverifyLogo size={32} />
            <div>
              <div className="font-bold text-base text-white leading-tight">IVerify</div>
              <div className="text-[11px] text-slate-400">Offline Authenticator • Boraine Tech</div>
            </div>
          </div>
          <div className="flex items-center gap-1 text-[11px] text-[#00AAAD] font-medium">
            <WifiOff className="w-3.5 h-3.5" />
            <span>crypto.subtle</span>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Card 1: Live 30-Second Rolling TOTP */}
          <div className="rounded-2xl bg-[#090D16] border border-slate-800 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                RFC 6238 Offline TOTP
              </span>
              <span className="text-[11px] text-[#00AAAD] font-medium">African Bank Digital ID</span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {/* Circular SVG Countdown Ring */}
                <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                  <svg width="64" height="64" className="-rotate-90">
                    <circle
                      cx="32"
                      cy="32"
                      r={radius}
                      stroke="#1e293b"
                      strokeWidth="4.5"
                      fill="none"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={radius}
                      stroke={remaining <= 5 ? "#FF9900" : "#00AAAD"}
                      strokeWidth="4.5"
                      fill="none"
                      strokeDasharray={circumference}
                      strokeDashoffset={circumference - progress}
                      strokeLinecap="round"
                    />
                  </svg>
                  <span className="absolute text-xs font-mono font-bold text-slate-200">
                    {remaining}s
                  </span>
                </div>

                <div>
                  <div className="text-3xl font-bold font-mono tracking-[0.18em] text-white">
                    {totpCode.slice(0, 3)} {totpCode.slice(3)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    30s rolling • HMAC-SHA1
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => copyText(totpCode, "totp")}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                title="Copy TOTP"
              >
                {copiedTotp ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Card 2: Offline OCRA Transaction Signer */}
          <div className="rounded-2xl bg-[#090D16] border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#FF9900]" />
                <span className="text-xs font-bold text-white">
                  Offline OCRA Transaction Signer
                </span>
              </div>
              <span className="text-[10px] px-2 py-0.5 rounded bg-[#00AAAD]/15 text-[#00AAAD] font-semibold">
                HMAC-SHA256
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  4-Digit Challenge
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={challengeCode}
                  onChange={(e) => setChallengeCode(e.target.value.replace(/\D/g, ""))}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-[#00AAAD] focus:outline-none focus:border-[#00AAAD]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Amount (ZAR)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={amountRand}
                  onChange={(e) => setAmountRand(e.target.value)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-sm font-mono text-white focus:outline-none focus:border-[#00AAAD]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Beneficiary Account
                </label>
                <input
                  type="text"
                  value={beneficiaryAccount}
                  onChange={(e) => setBeneficiaryAccount(e.target.value)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#00AAAD]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Branch / Ref
                </label>
                <input
                  type="text"
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#00AAAD]"
                />
              </div>
            </div>

            <div className="rounded-xl bg-slate-900 border border-[#00AAAD]/30 p-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  6-Digit Offline Release Code
                </div>
                <div className="text-2xl font-bold font-mono tracking-[0.2em] text-[#FF9900]">
                  {ocraSignature}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText(ocraSignature, "ocra")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00AAAD] hover:bg-[#009497] text-white text-xs font-semibold transition-colors"
              >
                {copiedOcra ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedOcra ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>

          {/* Card 3: Incoming African Bank Call Verification */}
          <div className="rounded-2xl bg-[#090D16] border border-emerald-500/30 p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-500/15 flex items-center justify-center text-emerald-400 shrink-0">
                <PhoneIncoming className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-white">African Bank Fraud &amp; Risk</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                </div>
                <div className="text-[11px] text-slate-400">087 575 9404 • Verified Caller</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-slate-400 uppercase">Badge</div>
              <div className="text-base font-bold font-mono tracking-widest text-[#00AAAD]">
                {callBadge}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

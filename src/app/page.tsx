import Link from "next/link";
import { ArrowRight, ShieldCheck, Smartphone, Building2, Lock, WifiOff } from "lucide-react";
import { IverifyLogo } from "@/components/IverifyLogo";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col justify-between">
      <header className="border-b border-slate-800/80 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <IverifyLogo size={38} />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-lg tracking-tight text-white">IVerify</span>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#00AAAD]/15 text-[#00AAAD] border border-[#00AAAD]/30">
                  Offline OCRA PoC
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Boraine Tech (Pty) Ltd • Engineered for African Bank Digital &amp; Cyber Risk
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
            <WifiOff className="w-4 h-4 text-[#FF9900]" />
            <span>Zero-Signal • Zero-Roaming • MITM-Resistant</span>
          </div>
        </div>
      </header>

      <section className="max-w-6xl mx-auto px-6 py-12 w-full">
        <div className="max-w-3xl mb-10">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-3">
            Offline Authentication &amp; Payload-Bound OCRA Signing
          </h1>
          <p className="text-slate-300 text-base leading-relaxed">
            When Smart inContact push notifications fail due to zero mobile data, international
            roaming, or SIM-swap/MITM attacks, <strong className="text-white">IVerify</strong>{" "}
            computes deterministic 6-digit offline signatures using isomorphic Web Crypto (
            <code className="text-[#00AAAD]">crypto.subtle</code>).
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <Link
            href="/portal"
            className="group rounded-2xl bg-white text-slate-900 p-6 border border-slate-200 shadow-lg hover:border-[#00AAAD] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-11 h-11 rounded-xl bg-[#00AAAD]/10 flex items-center justify-center text-[#00AAAD]">
                  <Building2 className="w-6 h-6" />
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  Screen A
                </span>
              </div>
              <h2 className="text-xl font-bold mb-2">
                African Bank Online Banking &amp; Business EFT Portal
              </h2>
              <p className="text-sm text-slate-600 mb-4">
                Simulate Smart inContact push timeout, issue a 4-digit OCRA challenge, test live
                MITM account/amount tampering, verify African Bank Call-Center identity, and inspect the
                SHA-256 hash-chained audit strip.
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#00AAAD] group-hover:translate-x-1 transition-transform">
              <span>Open Banking Portal</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            href="/authenticator"
            className="group rounded-2xl bg-slate-900/90 text-white p-6 border border-slate-800 shadow-lg hover:border-[#00AAAD] transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="w-11 h-11 rounded-xl bg-[#00AAAD]/15 flex items-center justify-center text-[#00AAAD]">
                  <Smartphone className="w-6 h-6" />
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-800 text-[#00AAAD] border border-[#00AAAD]/30">
                  Screen B • Offline PWA
                </span>
              </div>
              <h2 className="text-xl font-bold mb-2">IVerify Mobile Authenticator</h2>
              <p className="text-sm text-slate-300 mb-4">
                Dark-mode mobile companion with Airplane Mode simulator, live 30-second rolling
                RFC 6238 TOTP ring, offline OCRA transaction signer, and incoming African Bank Call
                verification badge.
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#FF9900] group-hover:translate-x-1 transition-transform">
              <span>Open Mobile Authenticator</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>

        <div className="mt-8 grid sm:grid-cols-3 gap-4 text-xs text-slate-400">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#00AAAD] shrink-0" />
            <div>
              <div className="font-semibold text-slate-200 mb-0.5">RFC 6238 Offline TOTP</div>
              30s rolling HMAC-SHA1 with ±1 window drift tolerance &amp; replay protection.
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#FF9900] shrink-0" />
            <div>
              <div className="font-semibold text-slate-200 mb-0.5">Payload-Bound OCRA</div>
              Binds account, branch, cents, reference &amp; challenge via HMAC-SHA256.
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 flex items-start gap-3">
            <WifiOff className="w-5 h-5 text-[#00AAAD] shrink-0" />
            <div>
              <div className="font-semibold text-slate-200 mb-0.5">100% Zero-Network</div>
              Identical <code className="text-slate-200">crypto.subtle</code> engine in API &amp;
              browser.
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800/80 px-6 py-4 text-center text-xs text-slate-500">
        Boraine Tech (Pty) Ltd • IVerify Proof-of-Concept • Pure Web Crypto API
      </footer>
    </main>
  );
}

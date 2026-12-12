"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  Truck,
  Sparkles,
  ShieldCheck,
  ArrowRight,
  Loader2,
  CheckCircle,
  Boxes,
} from "lucide-react";
import { BRAND } from "@/lib/brand";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(true);

  useEffect(() => {
    setEmail("");
    setPassword("");
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (!res.ok || data.status !== "success") {
        setError(data.message || "ভুল তথ্য প্রদান করা হয়েছে। পুনরায় চেষ্টা করুন।");
        setLoading(false);
        return;
      }

      setSuccess(true);
      if (data.token) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        localStorage.setItem("role", data.role);
      }

      setTimeout(() => {
        window.location.replace("/dashboard");
      }, 400);
    } catch (err: any) {
      setError(err?.message || "একটি অপ্রত্যাশিত সমস্যা ঘটেছে।");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#faf7f2] dark:bg-[#090e1a] p-4 sm:p-6 transition-colors">
      <div className="w-full max-w-5xl rounded-3xl bg-white dark:bg-[#111827] shadow-2xl border border-[#d6d0c4] dark:border-[#263449] grid grid-cols-1 lg:grid-cols-2 overflow-hidden">
        {/* Left Side: Royal Grain Navy & Harvest Gold Brand Showcase */}
        <div className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-[#0f1f38] via-[#1e3a5f] to-[#274c77] text-white relative overflow-hidden">
          <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-amber-400/15 blur-2xl pointer-events-none" />
          <div className="absolute -bottom-20 -left-20 w-80 h-80 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />

          {/* Top Brand Logo */}
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-white p-1.5 shadow-lg flex items-center justify-center ring-2 ring-amber-400/60">
              <Image
                src={BRAND.LOGO_AUTH}
                alt={BRAND.NAME_EN}
                width={56}
                height={56}
                priority
                className="object-contain"
              />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight leading-tight text-white">
                {BRAND.NAME_EN}
              </h1>
              <p className="text-sm text-amber-300 font-bold mt-0.5">
                {BRAND.NAME_BN}
              </p>
              <p className="text-[11px] text-slate-200/90 font-medium">
                {BRAND.DEALER_BN}
              </p>
            </div>
          </div>

          {/* Middle Value Proposition */}
          <div className="relative z-10 my-10 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/30 backdrop-blur-md text-xs font-bold tracking-wide text-amber-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>ফিড ডিস্ট্রিবিউশন, ডিম, বাচ্চা ও পরিবহন ERP</span>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight">
                পোল্ট্রি ও মাছের ফিড,
                <br />
                <span className="text-amber-300">ডিম ও পরিবহনের</span> স্মার্ট হিসাব।
              </h2>
              <p className="text-sm text-slate-200/90 leading-relaxed max-w-md">
                {BRAND.DESC_BN} নিজস্ব গাড়ি, ড্রাইভার, লোডার, ডিম বিনিময় ও দৈনিক কালেকশন খাতার পূর্ণাঙ্গ ব্যবস্থাপনা।
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-white/10 backdrop-blur-xs border border-amber-400/20">
                <Boxes className="w-5 h-5 text-amber-300 shrink-0" />
                <span className="text-xs font-semibold">ফিড, ডিম ও বাচ্চা স্টক</span>
              </div>
              <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-white/10 backdrop-blur-xs border border-amber-400/20">
                <Truck className="w-5 h-5 text-amber-300 shrink-0" />
                <span className="text-xs font-semibold">নিজস্ব গাড়ি ও ট্রিপ লাভ</span>
              </div>
            </div>
          </div>

          {/* Bottom Footer Credit */}
          <div className="relative z-10 pt-6 border-t border-white/15 flex items-center justify-between text-xs text-slate-200/80">
            <span>{BRAND.PROPRIETOR_BN}</span>
            <span>Software By: {BRAND.SOFTWARE_BY}</span>
          </div>
        </div>

        {/* Right Side: Auth Form */}
        <div className="p-8 sm:p-12 flex flex-col justify-center">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <div className="w-12 h-12 rounded-xl bg-white border border-[#d6d0c4] p-1 shadow-sm flex items-center justify-center">
              <Image
                src={BRAND.LOGO_AUTH}
                alt={BRAND.NAME_EN}
                width={42}
                height={42}
                priority
                className="object-contain"
              />
            </div>
            <div>
              <h2 className="text-base font-black text-[#1e3a5f] dark:text-white leading-tight">
                {BRAND.NAME_EN}
              </h2>
              <p className="text-xs text-amber-700 dark:text-amber-400 font-bold">
                {BRAND.NAME_BN} • {BRAND.DEALER_BN}
              </p>
            </div>
          </div>

          <div className="mb-8">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-bold mb-3 border border-amber-200 dark:border-amber-800/50">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>নিরাপদ অ্যাডমিন ও স্টাফ লগইন</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              পুনরায় স্বাগতম
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
              {BRAND.NAME_BN} ম্যানেজমেন্ট প্যানেলে প্রবেশ করতে ইমেইল বা মোবাইল নম্বর দিন
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
              {error}
            </div>
          )}

          {success && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              লগইন সফল হয়েছে! ড্যাশবোর্ডে নিয়ে যাওয়া হচ্ছে...
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4" autoComplete="off">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider">
                ইমেইল / মোবাইল নম্বর
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  name="email"
                  required
                  readOnly={isReadOnly}
                  onFocus={() => setIsReadOnly(false)}
                  onClick={() => setIsReadOnly(false)}
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@ihpoultryfeeds.com বা মোবাইল নম্বর"
                  className="w-full h-[42px] pl-10 pr-3.5 rounded-xl bg-white dark:bg-slate-800/90 text-sm text-slate-800 dark:text-white border-[1.5px] border-[#d6d0c4] dark:border-[#263449] focus:outline-none focus:border-[#1e3a5f] transition-all font-medium"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  পাসওয়ার্ড
                </label>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  required
                  readOnly={isReadOnly}
                  onFocus={() => setIsReadOnly(false)}
                  onClick={() => setIsReadOnly(false)}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-[42px] pl-10 pr-10 rounded-xl bg-white dark:bg-slate-800/90 text-sm text-slate-800 dark:text-white border-[1.5px] border-[#d6d0c4] dark:border-[#263449] focus:outline-none focus:border-[#1e3a5f] transition-all font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-[42px] rounded-xl bg-gradient-to-r from-[#132642] via-[#1e3a5f] to-[#274c77] hover:from-[#0f1f38] hover:to-[#1e3a5f] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all disabled:opacity-70 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>যাচাই করা হচ্ছে...</span>
                </>
              ) : (
                <>
                  <span>লগইন করুন</span>
                  <ArrowRight className="w-4 h-4 text-amber-300" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-[11px] text-center text-slate-400">
            {BRAND.ADDRESS_BN} • {BRAND.PHONES_COMBINED}
          </p>
        </div>
      </div>
    </div>
  );
}

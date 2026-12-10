"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabase/client";

// Only send people to pages inside the dashboard, never to another website
function safeNext(value: string | null) {
  return value && /^\/dashboard(\/|\?|$)/.test(value) ? value : "/dashboard";
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasNext, setHasNext] = useState(false);

  // Next.js can keep this page's old state alive after you leave it.
  // Reset everything whenever the page is shown again (for example after Sign Out).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setLoading(false);
    setPassword("");
    setShowPassword(false);
    setErrorMessage("");
    setHasNext(new URLSearchParams(window.location.search).has("next"));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage("");
    setLoading(true);

    // 1. Check the email and password with Supabase Auth
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      setErrorMessage("Incorrect email or password.");
      setLoading(false);
      return;
    }

    // 2. Make sure this user has at least one role in our database
    const { data: roles, error: roleError } = await supabase
      .from("user_roles")
      .select("role_name")
      .eq("user_id", data.user.id)
      .limit(1);

    if (roleError || !roles || roles.length === 0) {
      await supabase.auth.signOut();
      setErrorMessage("No role is assigned to this account. Contact ITRO.");
      setLoading(false);
      return;
    }

    // 3. Everything is fine: go to the page the person was headed to
    //    (for example a request opened from a QR code), or the dashboard
    const target = safeNext(
      new URLSearchParams(window.location.search).get("next")
    );
    router.push(target);
    setPassword("");
    setLoading(false);
  }

  return (
    <main
      className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 pb-20"
      style={{
        backgroundColor: "#050B1F",
        backgroundImage:
          "radial-gradient(circle at 20% 30%, rgba(0,59,122,0.45), transparent 45%), radial-gradient(circle at 85% 80%, rgba(255,199,44,0.10), transparent 40%)",
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-md">
        <div className="mx-auto mb-4 h-20 w-20">
          <Image
            src="/apc-logo.png"
            alt="Asia Pacific College seal"
            width={80}
            height={80}
            priority
            className="h-20 w-20 object-contain"
          />
        </div>

        <h1 className="text-center text-4xl font-bold tracking-tight text-white">
          DocuPulse
        </h1>
        <p className="mt-2 text-center text-sm text-slate-300">
          Asia Pacific College · Document Tracking
        </p>
        <div className="mx-auto mt-4 h-0.5 w-12 rounded-full bg-[#FFC72C]" />

        {hasNext && (
          <p className="mt-5 rounded-lg border border-[#FFC72C]/40 bg-[#FFC72C]/10 px-4 py-2 text-center text-sm text-slate-200">
            Please sign in to open the page you scanned or clicked.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-400"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="yourname@apc.edu.ph"
              required
              className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-white placeholder:text-slate-400 focus:border-[#FFC72C] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-xs font-semibold uppercase tracking-widest text-slate-400"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 pr-16 text-white placeholder:text-slate-400 focus:border-[#FFC72C] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-300 hover:text-white"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {errorMessage && (
            <p className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
              {errorMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#FFC72C] py-3 font-semibold text-[#003B7A] transition hover:brightness-110 disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign In →"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          No account yet? Contact the ITRO office for access.
        </p>
      </div>

      <footer className="absolute bottom-4 flex flex-col items-center gap-2">
        <div className="flex items-center gap-2">
          <Image
            src="/team-logo.png"
            alt="Team PentaByte logo"
            width={28}
            height={28}
            className="h-7 w-7 object-contain"
          />
          <p className="text-xs text-slate-400">Developed by Team PentaByte</p>
        </div>
        <Link
          href="/about"
          className="text-xs text-slate-300 underline-offset-2 hover:text-white hover:underline"
        >
          About DocuPulse
        </Link>
        <p className="text-xs text-slate-500">
          © 2026 Asia Pacific College. All rights reserved.
        </p>
      </footer>
    </main>
  );
}

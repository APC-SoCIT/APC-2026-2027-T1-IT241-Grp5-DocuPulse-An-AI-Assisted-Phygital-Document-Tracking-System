"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type GateState = "checking" | "allowed" | "denied";

// Shows a page only to the roles in "allow". Everyone else sees a short
// "no access" message. (The database and server still protect the data.)
export default function RoleGate({
  allow,
  children,
}: Readonly<{ allow: string[]; children: React.ReactNode }>) {
  const [state, setState] = useState<GateState>("checking");
  const allowKey = allow.join("|");

  useEffect(() => {
    let active = true;

    async function check() {
      const allowed = allowKey.split("|");

      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        if (active) setState("denied");
        return;
      }

      const { data } = await supabase
        .from("user_roles")
        .select("role_name")
        .eq("user_id", userData.user.id);

      const roles = (data ?? []).map((r) => r.role_name as string);
      if (active) {
        setState(
          roles.some((role) => allowed.includes(role)) ? "allowed" : "denied"
        );
      }
    }

    void check();
    return () => {
      active = false;
    };
  }, [allowKey]);

  return (
    <>
      {state === "checking" && (
        <p className="p-8 text-sm text-slate-500">Checking access...</p>
      )}

      {state === "denied" && (
        <section className="p-4 sm:p-8">
          <div className="max-w-xl rounded-md border border-slate-300 bg-white p-6">
            <h1 className="font-serif text-2xl text-[#003B7A]">
              You don&apos;t have access to this page
            </h1>
            <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
            <p className="mt-3 text-sm text-slate-600">
              This page is for: {allow.join(", ")}. If you think you should
              have access, contact the ITRO office.
            </p>
            <Link
              href="/dashboard"
              className="mt-5 inline-block rounded-md bg-[#003B7A] px-5 py-2 text-sm font-semibold text-white hover:brightness-125"
            >
              Back to Dashboard
            </Link>
          </div>
        </section>
      )}

      <div className={state === "allowed" ? "" : "hidden"}>{children}</div>
    </>
  );
}

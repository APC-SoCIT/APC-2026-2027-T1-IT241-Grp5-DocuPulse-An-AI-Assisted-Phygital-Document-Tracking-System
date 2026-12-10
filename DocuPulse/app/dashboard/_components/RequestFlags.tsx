"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type Flag = {
  level: "warning" | "info";
  title: string;
  detail: string;
};

type Loaded = { id: string; flags: Flag[] };

export default function RequestFlags({ id }: Readonly<{ id: string }>) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data, error } = await supabase.rpc("request_flags", {
        p_requisition_id: id,
      });
      if (active && !error && Array.isArray(data)) {
        setLoaded({ id, flags: data as Flag[] });
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  // Show nothing for requestors, or while another request's checks are loading
  if (!loaded || loaded.id !== id || loaded.flags.length === 0) return null;

  return (
    <div className="rounded-md border border-slate-300 bg-slate-50 p-4">
      <h3 className="text-sm font-semibold text-slate-800">
        Review notes (automatic checks)
      </h3>
      <p className="mt-1 text-xs text-slate-500">
        These checks only point things out. They do not block anything, and you
        decide.
      </p>
      <ul className="mt-3 space-y-2">
        {loaded.flags.map((flag) => (
          <li
            key={flag.title}
            className={`rounded-md border px-3 py-2 text-sm ${
              flag.level === "warning"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-blue-200 bg-blue-50 text-blue-900"
            }`}
          >
            <p className="font-semibold">{flag.title}</p>
            <p className="mt-0.5">{flag.detail}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type Tag = {
  tag: string;
  matched: string[];
};

type Loaded = { id: string; tags: Tag[] };

export default function RequestTags({ id }: Readonly<{ id: string }>) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data, error } = await supabase.rpc("classify_request", {
        p_requisition_id: id,
      });
      if (active && !error && Array.isArray(data)) {
        setLoaded({ id, tags: data as Tag[] });
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  // Show nothing while loading, or while another request's tags are loading
  if (!loaded || loaded.id !== id || loaded.tags.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-slate-500">Suggested tags (automatic):</span>
      {loaded.tags.map((t) => (
        <span
          key={t.tag}
          title={
            t.matched.length > 0
              ? `Matched words: ${t.matched.join(", ")}`
              : "Based on the type of form"
          }
          className="rounded-md border border-slate-300 bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
        >
          {t.tag}
        </span>
      ))}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type Suggestion = {
  level: "warning" | "info";
  title: string;
  detail: string;
  action?: string;
};

type Loaded = { id: string; items: Suggestion[] };

export default function RoutingSuggestion({
  id,
  onChanged,
}: Readonly<{ id: string; onChanged: () => void }>) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      const { data, error } = await supabase.rpc("routing_suggestions", {
        p_requisition_id: id,
      });
      if (active && !error && Array.isArray(data)) {
        setLoaded({ id, items: data as Suggestion[] });
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  async function sendToExecutiveDirector() {
    setBusy(true);
    setErrorMessage("");

    const { error } = await supabase.rpc("request_exec_review", {
      p_requisition_id: id,
      p_reason: reason,
    });

    if (error) {
      setErrorMessage(error.message);
      setBusy(false);
      return;
    }

    setDone(
      "The Executive Director was added to this request. After you approve it, it goes to the Executive Director before Logistics."
    );
    setLoaded({ id, items: [] });
    setConfirming(false);
    setReason("");
    setBusy(false);
    onChanged();
  }

  if (done) {
    return (
      <p className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
        {done}
      </p>
    );
  }

  // Show nothing while loading, or while another request's check is loading
  if (!loaded || loaded.id !== id || loaded.items.length === 0) return null;

  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 p-4">
      <h3 className="text-sm font-semibold text-amber-900">
        Routing suggestion (automatic)
      </h3>
      <p className="mt-1 text-xs text-amber-900">
        This only recommends. You decide whether to add the review.
      </p>

      <ul className="mt-3 space-y-3">
        {loaded.items.map((item) => (
          <li key={item.title}>
            <p className="text-sm font-semibold text-amber-900">{item.title}</p>
            <p className="mt-0.5 text-sm text-amber-900">{item.detail}</p>

            {item.action === "send_to_executive_director" && !confirming && (
              <button
                type="button"
                onClick={() => {
                  setConfirming(true);
                  setErrorMessage("");
                }}
                className="mt-3 rounded-md border border-amber-500 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
              >
                Send for Executive Director review
              </button>
            )}

            {item.action === "send_to_executive_director" && confirming && (
              <div className="mt-3 rounded-md border border-amber-300 bg-white p-3">
                <p className="text-sm text-slate-700">
                  The Executive Director will review this request after you
                  approve it, and before Logistics. This cannot be undone from
                  this screen. The requestor will be notified.
                </p>
                <label
                  htmlFor="routeReason"
                  className="mt-3 block text-sm font-medium text-slate-700"
                >
                  Reason (optional)
                </label>
                <textarea
                  id="routeReason"
                  maxLength={500}
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Example: Large order for the new semester"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#003B7A] focus:outline-none"
                />

                {errorMessage && (
                  <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {errorMessage}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => void sendToExecutiveDirector()}
                    disabled={busy}
                    className="rounded-md bg-[#003B7A] px-4 py-2 text-sm font-semibold text-white hover:brightness-125 disabled:opacity-60"
                  >
                    {busy ? "Saving..." : "Yes, add the review"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirming(false);
                      setErrorMessage("");
                    }}
                    disabled={busy}
                    className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Not now
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
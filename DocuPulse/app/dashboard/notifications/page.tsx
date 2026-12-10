"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type Notice = {
  id: string;
  created_at: string;
  requisition_id: string | null;
  title: string;
  message: string | null;
  is_read: boolean;
};

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const tabClass = (active: boolean) =>
  `rounded-md px-4 py-2 text-sm font-semibold transition ${
    active
      ? "bg-[#003B7A] text-white"
      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
  }`;

export default function NotificationsPage() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [show, setShow] = useState<"all" | "unread">("all");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  // Open on the Unread tab when arriving from the dashboard card
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("show");
    if (wanted === "unread") setShow("unread");
  }, []);

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("notifications")
        .select("id, created_at, requisition_id, title, message, is_read")
        .eq("user_id", userData.user.id)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        setErrorMessage("Could not load your notifications. Please try again.");
      } else {
        setNotices((data ?? []) as Notice[]);
      }
      setLoading(false);
    }

    load();
  }, []);

  async function markRead(id: string) {
    setNotices((current) =>
      current.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  }

  async function markAllRead() {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;

    setNotices((current) => current.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userData.user.id)
      .eq("is_read", false);
  }

  const unreadCount = notices.filter((n) => !n.is_read).length;
  const shown = notices.filter((n) => show === "all" || !n.is_read);

  return (
    <section className="p-8">
      {/* Page heading */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-[#003B7A]">Notifications</h1>
          <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
          <p className="mt-3 text-sm text-slate-500">
            Updates about the requests you have submitted. Click one to open
            the request.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="rounded-md border border-[#003B7A] px-5 py-2.5 text-sm font-semibold text-[#003B7A] transition hover:bg-[#003B7A] hover:text-white"
          >
            Mark all as read
          </button>
        )}
      </div>

      {errorMessage && (
        <p className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </p>
      )}

      {!loading && notices.length > 0 && (
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setShow("all")}
            className={tabClass(show === "all")}
          >
            All ({notices.length})
          </button>
          <button
            type="button"
            onClick={() => setShow("unread")}
            className={tabClass(show === "unread")}
          >
            Unread ({unreadCount})
          </button>
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading your notifications...</p>
      ) : notices.length === 0 ? (
        <div className="rounded-md border border-slate-300 bg-white px-6 py-8 text-sm text-slate-600">
          You have no notifications yet.
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-md border border-slate-300 bg-white px-6 py-8 text-sm text-slate-600">
          You have no unread notifications.
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-300 bg-white">
          {shown.map((n) => {
            const body = (
              <>
                <div className="flex items-center justify-between gap-3">
                  <p
                    className={`text-sm ${
                      n.is_read
                        ? "text-slate-700"
                        : "font-semibold text-slate-900"
                    }`}
                  >
                    {n.title}
                  </p>
                  <p className="whitespace-nowrap text-xs text-slate-500">
                    {formatDateTime(n.created_at)}
                  </p>
                </div>
                {n.message && (
                  <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                )}
              </>
            );

            const rowClass = `block border-l-4 px-5 py-4 transition hover:bg-slate-50 ${
              n.is_read ? "border-transparent" : "border-[#FFC72C] bg-amber-50/40"
            }`;

            return (
              <li key={n.id}>
                {n.requisition_id ? (
                  <Link
                    href={`/dashboard/requisitions/${n.requisition_id}`}
                    onClick={() => markRead(n.id)}
                    className={rowClass}
                  >
                    {body}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => markRead(n.id)}
                    className={`${rowClass} w-full text-left`}
                  >
                    {body}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
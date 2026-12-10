"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase/client";

type IconName = "clock" | "check" | "cross" | "bell" | "inbox";

type Tone = "gold" | "green" | "red" | "navy";

type Item = {
  label: string;
  hint: string;
  value: number | null;
  href: string;
  icon: IconName;
  tone: Tone;
};

// Roles that have an approval stage right now
const reviewerRoles = [
  "Department Head",
  "Executive Director",
  "Finance",
  "Logistics",
];

// Styles for the tinted cards (My requests)
const cardTone: Record<Tone, { card: string; chip: string; num: string }> = {
  gold: {
    card: "bg-[#FFF8E1] border-[#F0D27A]",
    chip: "bg-[#FFC72C] text-[#003B7A]",
    num: "text-[#7A5A00]",
  },
  green: {
    card: "bg-[#ECFDF5] border-[#9AD8B4]",
    chip: "bg-[#15803D] text-white",
    num: "text-[#166534]",
  },
  red: {
    card: "bg-[#FEF2F2] border-[#F0A8A8]",
    chip: "bg-[#B91C1C] text-white",
    num: "text-[#991B1B]",
  },
  navy: {
    card: "bg-[#EFF6FF] border-[#A9C6EC]",
    chip: "bg-[#003B7A] text-white",
    num: "text-[#003B7A]",
  },
};

// Styles for the list rows (Review)
const rowTone: Record<Tone, { chip: string; num: string }> = {
  gold: { chip: "bg-[#FFF8E1] text-[#7A5A00]", num: "text-[#7A5A00]" },
  green: { chip: "bg-[#ECFDF5] text-[#166534]", num: "text-[#166534]" },
  red: { chip: "bg-[#FEF2F2] text-[#991B1B]", num: "text-[#991B1B]" },
  navy: { chip: "bg-[#EFF6FF] text-[#003B7A]", num: "text-[#003B7A]" },
};

function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "clock" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      )}
      {name === "check" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 12.5l2.7 2.7L16 9.5" />
        </>
      )}
      {name === "cross" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M9 9l6 6M15 9l-6 6" />
        </>
      )}
      {name === "bell" && (
        <>
          <path d="M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6z" />
          <path d="M10 19a2 2 0 004 0" />
        </>
      )}
      {name === "inbox" && (
        <>
          <path d="M4 13l2-7h12l2 7v5H4z" />
          <path d="M4 13h5l1 2h4l1-2h5" />
        </>
      )}
    </svg>
  );
}

// Tinted cards
function TintedCards({ items }: { items: Item[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const tone = cardTone[item.tone];
        return (
          <Link
            key={item.label}
            href={item.href}
            className={`group flex flex-col gap-3 rounded-lg border p-5 transition hover:brightness-95 ${tone.card}`}
          >
            <div className="flex items-start justify-between">
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-full ${tone.chip}`}
              >
                <Icon name={item.icon} />
              </span>
              <span className="text-sm font-semibold text-[#003B7A] group-hover:underline">
                View →
              </span>
            </div>
            <div>
              <p className="text-sm text-slate-700">{item.label}</p>
              <p className={`text-4xl font-bold ${tone.num}`}>
                {item.value ?? "-"}
              </p>
              <p className="mt-1 text-xs text-slate-600">{item.hint}</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

// Status list
function StatusList({
  items,
  flagFirst,
}: {
  items: Item[];
  flagFirst: boolean;
}) {
  return (
    <div className="max-w-3xl overflow-hidden rounded-lg border border-slate-300 bg-white">
      {items.map((item, index) => {
        const tone = rowTone[item.tone];
        return (
          <Link
            key={item.label}
            href={item.href}
            className="flex items-center gap-4 border-b border-slate-200 px-5 py-4 transition last:border-b-0 hover:bg-slate-50"
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tone.chip}`}
            >
              <Icon name={item.icon} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
                {item.label}
                {flagFirst && index === 0 && (item.value ?? 0) > 0 && (
                  <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    Action needed
                  </span>
                )}
              </p>
              <p className="text-xs text-slate-600">{item.hint}</p>
            </div>
            <p className={`min-w-12 text-right text-3xl font-bold ${tone.num}`}>
              {item.value ?? "-"}
            </p>
            <span className="text-sm font-semibold text-[#003B7A]">→</span>
          </Link>
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  const [isReviewer, setIsReviewer] = useState(false);
  const [mine, setMine] = useState<number[] | null>(null);
  const [review, setReview] = useState<number[] | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    async function loadCounts() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;
      const uid = userData.user.id;

      const { data: roleRows } = await supabase
        .from("user_roles")
        .select("role_name")
        .eq("user_id", uid);
      const roles = (roleRows ?? []).map((r) => r.role_name);
      const reviewer = roles.some((r) => reviewerRoles.includes(r));
      setIsReviewer(reviewer);

      // Numbers about my own requests
      const myResults = await Promise.all([
        supabase
          .from("requisitions")
          .select("id", { count: "exact", head: true })
          .eq("requestor_id", uid)
          .eq("overall_status", "Pending"),
        supabase
          .from("requisitions")
          .select("id", { count: "exact", head: true })
          .eq("requestor_id", uid)
          .eq("overall_status", "Approved"),
        supabase
          .from("requisitions")
          .select("id", { count: "exact", head: true })
          .eq("requestor_id", uid)
          .eq("overall_status", "Rejected"),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", uid)
          .eq("is_read", false),
      ]);

      // Numbers about the review work (reviewers only)
      let reviewResults: { count: number | null; error: unknown }[] = [];
      if (reviewer) {
        reviewResults = await Promise.all([
          supabase
            .from("requisitions")
            .select("id", { count: "exact", head: true })
            .eq("overall_status", "Pending")
            .neq("requestor_id", uid)
            .in("assigned_department", roles),
          supabase
            .from("approvals")
            .select("id", { count: "exact", head: true })
            .eq("approver_id", uid)
            .eq("status", "Approved"),
          supabase
            .from("approvals")
            .select("id", { count: "exact", head: true })
            .eq("approver_id", uid)
            .eq("status", "Rejected"),
        ]);
      }

      if ([...myResults, ...reviewResults].some((r) => r.error)) {
        setLoadError("Could not load some of the numbers. Please refresh.");
      }

      setMine(myResults.map((r) => r.count ?? 0));
      setReview(reviewer ? reviewResults.map((r) => r.count ?? 0) : null);
    }

    loadCounts();
  }, []);

  const reviewItems: Item[] = [
    {
      label: "Waiting for my review",
      hint: "Needs your decision",
      value: review ? review[0] : null,
      href: "/dashboard/approvals",
      icon: "inbox",
      tone: "gold",
    },
    {
      label: "Approved by me",
      hint: "Forms you signed",
      value: review ? review[1] : null,
      href: "/dashboard/history?result=Approved",
      icon: "check",
      tone: "green",
    },
    {
      label: "Rejected by me",
      hint: "Forms you turned down",
      value: review ? review[2] : null,
      href: "/dashboard/history?result=Rejected",
      icon: "cross",
      tone: "red",
    },
  ];

  const myItems: Item[] = [
    {
      label: "Pending requests",
      hint: "Still moving through review",
      value: mine ? mine[0] : null,
      href: "/dashboard/requisitions?status=Pending",
      icon: "clock",
      tone: "gold",
    },
    {
      label: "Fully approved",
      hint: "Passed every stage",
      value: mine ? mine[1] : null,
      href: "/dashboard/requisitions?status=Approved",
      icon: "check",
      tone: "green",
    },
    {
      label: "Rejected",
      hint: "Closed by a reviewer",
      value: mine ? mine[2] : null,
      href: "/dashboard/requisitions?status=Rejected",
      icon: "cross",
      tone: "red",
    },
    {
      label: "Unread notifications",
      hint: "New messages for you",
      value: mine ? mine[3] : null,
      href: "/dashboard/notifications?show=unread",
      icon: "bell",
      tone: "navy",
    },
  ];

  return (
    <section className="p-8">
      {/* Page heading */}
      <div className="mb-8">
        <h1 className="font-serif text-3xl text-[#003B7A]">Dashboard</h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          Where your requests stand and, if you review requests, your review
          work. Click any card or row to open it.
        </p>
      </div>

      {loadError && (
        <p className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </p>
      )}

      {isReviewer && (
        <>
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Review</h2>
          <StatusList items={reviewItems} flagFirst />
        </>
      )}

      <h2
        className={`mb-3 text-sm font-semibold text-slate-800 ${
          isReviewer ? "mt-10" : ""
        }`}
      >
        My requests
      </h2>
      <TintedCards items={myItems} />
    </section>
  );
}

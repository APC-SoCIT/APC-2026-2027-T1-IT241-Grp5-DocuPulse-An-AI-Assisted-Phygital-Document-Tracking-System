"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import RequestSummary from "../_components/RequestSummary";
import { supabase } from "../../../lib/supabase/client";

type QueueRow = {
  id: string;
  control_number: string | null;
  form_type: string;
  document_type: string | null;
  department: string;
  requested_by: string | null;
  date_filed: string | null;
  date_needed: string | null;
  assigned_department: string | null;
  general_requisition_requests: { total_amount: number }[] | null;
  library_requisition_requests: { total_amount: number }[] | null;
};

type Urgency = "overdue" | "urgent" | "soon" | "normal" | "none";
type UrgencyFilter = "All" | Urgency;
type SortBy = "urgent" | "oldest" | "amount";

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

const formTypes = [
  "All forms",
  "Requisition Form",
  "Food Allowance Request",
  "Library Requisition",
];

const urgencyOrder: Urgency[] = ["overdue", "urgent", "soon", "normal", "none"];

const urgencyLabel: Record<Urgency, string> = {
  overdue: "Overdue",
  urgent: "Urgent",
  soon: "Needed soon",
  normal: "Normal",
  none: "No date",
};

const urgencyStyle: Record<Urgency, string> = {
  overdue: "bg-red-100 text-red-800",
  urgent: "bg-orange-100 text-orange-800",
  soon: "bg-amber-100 text-amber-800",
  normal: "bg-slate-100 text-slate-700",
  none: "bg-slate-100 text-slate-500",
};

const filterClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#003B7A] focus:outline-none";

// Works for both dates ("2026-11-19") and timestamps
function formatDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return date.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Today in Manila as YYYY-MM-DD. Only call this inside an effect or handler.
function todayManila() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

function daysUntil(dateNeeded: string | null, today: string): number | null {
  if (!dateNeeded || !today) return null;
  const needed = Date.parse(`${dateNeeded}T00:00:00Z`);
  const now = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(needed) || Number.isNaN(now)) return null;
  return Math.round((needed - now) / 86400000);
}

function urgencyOf(days: number | null): Urgency {
  if (days === null) return "none";
  if (days < 0) return "overdue";
  if (days <= 2) return "urgent";
  if (days <= 7) return "soon";
  return "normal";
}

function dueText(days: number | null) {
  if (days === null) return "";
  if (days < 0) return `${-days} day${days === -1 ? "" : "s"} overdue`;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

function amountOf(row: QueueRow): number | null {
  const general = row.general_requisition_requests?.[0]?.total_amount;
  const library = row.library_requisition_requests?.[0]?.total_amount;
  const value = general ?? library;
  return value === undefined || value === null ? null : Number(value);
}

function amountText(row: QueueRow, amount: number | null) {
  if (row.document_type === "Issue from stock") return "From stock, no cost";
  if (row.form_type === "Food Allowance Request") return "Cost set by Logistics";
  return amount === null ? "-" : peso.format(amount);
}

export default function ApprovalsPage() {
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [today, setToday] = useState("");
  const [queueLoading, setQueueLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<QueueRow | null>(null);

  // Filters and sorting
  const [search, setSearch] = useState("");
  const [formFilter, setFormFilter] = useState("All forms");
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>("All");
  const [sortBy, setSortBy] = useState<SortBy>("urgent");

  // Decision box
  const [remarks, setRemarks] = useState("");
  const [costPerPax, setCostPerPax] = useState("");
  const [pax, setPax] = useState(0);
  const [deciding, setDeciding] = useState(false);
  const [decisionError, setDecisionError] = useState("");
  const [notice, setNotice] = useState("");

  // Load the queue
  useEffect(() => {
    async function loadQueue() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setQueueLoading(false);
        return;
      }
      const uid = userData.user.id;

      // Which offices does this person belong to?
      const { data: roleRows } = await supabase
        .from("user_roles")
        .select("role_name")
        .eq("user_id", uid);
      const roleNames = (roleRows ?? []).map((r) => r.role_name);

      if (roleNames.length === 0) {
        setQueueLoading(false);
        return;
      }

      // Only requests currently assigned to one of those offices
      // (the database also checks this, and the department for Department Heads)
      const { data, error } = await supabase
        .from("requisitions")
        .select(
          "id, control_number, form_type, document_type, department, requested_by, date_filed, date_needed, assigned_department, general_requisition_requests(total_amount), library_requisition_requests(total_amount)"
        )
        .eq("overall_status", "Pending")
        .neq("requestor_id", uid)
        .in("assigned_department", roleNames)
        .order("created_at", { ascending: true });

      if (error) {
        setLoadError("Could not load the approval queue. Please try again.");
      } else {
        setToday(todayManila());
        setQueue((data ?? []) as unknown as QueueRow[]);
      }
      setQueueLoading(false);
    }

    void loadQueue();
  }, []);

  async function openRequest(row: QueueRow) {
    setSelected(row);
    setRemarks("");
    setCostPerPax("");
    setPax(0);
    setDecisionError("");
    setNotice("");

    // Logistics needs the head count to show the approved total
    if (
      row.form_type === "Food Allowance Request" &&
      row.assigned_department === "Logistics"
    ) {
      const { data } = await supabase
        .from("food_allowance_requests")
        .select("internal_participants, external_participants")
        .eq("requisition_id", row.id)
        .maybeSingle();
      setPax(
        (data?.internal_participants ?? 0) + (data?.external_participants ?? 0)
      );
    }
  }

  const needsBudget =
    selected?.form_type === "Food Allowance Request" &&
    selected?.assigned_department === "Logistics";
  const costNumber = Number(costPerPax);
  const budgetTotal = costNumber > 0 ? costNumber * pax : 0;

  async function decide(decision: "Approved" | "Rejected") {
    if (!selected) return;

    if (decision === "Rejected" && !remarks.trim()) {
      setDecisionError("Please give a reason for rejecting this request.");
      return;
    }

    if (decision === "Approved" && needsBudget) {
      if (costPerPax.trim() === "" || Number.isNaN(costNumber) || costNumber <= 0) {
        setDecisionError("Please enter the approved cost per person.");
        return;
      }
    }

    setDeciding(true);
    setDecisionError("");

    const { error } =
      decision === "Approved" && needsBudget
        ? await supabase.rpc("approve_food_with_budget", {
            p_requisition_id: selected.id,
            p_cost_per_pax: costNumber,
            p_remarks: remarks.trim() || null,
          })
        : await supabase.rpc("decide_requisition", {
            p_requisition_id: selected.id,
            p_decision: decision,
            p_remarks: remarks.trim() || null,
          });

    if (error) {
      setDecisionError(error.message);
      setDeciding(false);
      return;
    }

    setQueue((current) => current.filter((r) => r.id !== selected.id));
    setNotice(
      `${selected.control_number} was ${
        decision === "Approved" ? "approved" : "rejected"
      }.`
    );
    setSelected(null);
    setDeciding(false);
  }

  function clearFilters() {
    setSearch("");
    setFormFilter("All forms");
    setUrgencyFilter("All");
  }

  // Work out each request's priority, then filter and sort
  const rows = queue.map((row) => {
    const days = daysUntil(row.date_needed, today);
    return { row, days, urgency: urgencyOf(days), amount: amountOf(row) };
  });

  const counts: Record<Urgency, number> = {
    overdue: 0,
    urgent: 0,
    soon: 0,
    normal: 0,
    none: 0,
  };
  rows.forEach((r) => {
    counts[r.urgency] += 1;
  });

  const query = search.trim().toLowerCase();
  const shown = rows.filter(({ row, urgency }) => {
    if (formFilter !== "All forms" && row.form_type !== formFilter) return false;
    if (urgencyFilter !== "All" && urgency !== urgencyFilter) return false;
    if (query) {
      const haystack = [
        row.control_number,
        row.requested_by,
        row.department,
        row.form_type,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const sorted = [...shown].sort((a, b) => {
    if (sortBy === "urgent") {
      if (a.days === null && b.days === null) return 0;
      if (a.days === null) return 1;
      if (b.days === null) return -1;
      return a.days - b.days;
    }
    if (sortBy === "amount") {
      return (b.amount ?? -1) - (a.amount ?? -1);
    }
    return 0; // oldest first: keep the order the list was loaded in
  });

  const filtersActive =
    search.trim() !== "" || formFilter !== "All forms" || urgencyFilter !== "All";

  return (
    <section className="p-4 sm:p-8">
      {/* Page heading */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-[#003B7A]">Approvals</h1>
          <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
          <p className="mt-3 text-sm text-slate-500">
            Requests waiting for your review. Most urgent first by default.
          </p>
        </div>

        <Link
          href="/dashboard/history"
          className="rounded-md border border-[#003B7A] px-5 py-2.5 text-sm font-semibold text-[#003B7A] transition hover:bg-[#003B7A] hover:text-white"
        >
          View history of signed forms
        </Link>
      </div>

      {notice && (
        <p className="mb-6 rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          {notice}{" "}
          <Link
            href="/dashboard/history"
            className="font-semibold underline"
          >
            See it in History
          </Link>
        </p>
      )}

      {loadError && (
        <p className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </p>
      )}

      {queueLoading ? (
        <p className="text-sm text-slate-500">Loading the queue...</p>
      ) : queue.length === 0 ? (
        <div className="rounded-md border border-slate-300 bg-white px-6 py-8 text-sm text-slate-600">
          Nothing is waiting for your review.
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="mb-4 space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search the queue"
                placeholder="Search control number, name, or department"
                className={`${filterClass} w-full max-w-sm`}
              />
              <select
                value={formFilter}
                onChange={(e) => setFormFilter(e.target.value)}
                aria-label="Filter by form"
                className={filterClass}
              >
                {formTypes.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                value={urgencyFilter}
                onChange={(e) =>
                  setUrgencyFilter(e.target.value as UrgencyFilter)
                }
                aria-label="Filter by priority"
                className={filterClass}
              >
                <option value="All">All priorities ({queue.length})</option>
                {urgencyOrder.map((u) => (
                  <option key={u} value={u}>
                    {urgencyLabel[u]} ({counts[u]})
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                aria-label="Sort the queue"
                className={filterClass}
              >
                <option value="urgent">Most urgent first</option>
                <option value="oldest">Oldest first</option>
                <option value="amount">Highest amount first</option>
              </select>
              {filtersActive && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-sm font-medium text-[#003B7A] hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Showing {sorted.length} of {queue.length}. Priority comes from the
              date needed: Urgent is within 2 days, Needed soon is within 7
              days, and Overdue means the date has passed. Library requests have
              no date needed.
            </p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
            <ul className="h-fit divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-300 bg-slate-50">
              {sorted.length === 0 ? (
                <li className="px-4 py-4 text-sm text-slate-500">
                  Nothing matches these filters.
                </li>
              ) : (
                sorted.map(({ row, days, urgency, amount }) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => void openRequest(row)}
                      className={`block w-full border-l-4 px-4 py-4 text-left transition ${
                        selected?.id === row.id
                          ? "border-[#FFC72C] bg-white"
                          : "border-transparent hover:bg-white/70"
                      }`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-[#003B7A]">
                          {row.control_number}
                        </span>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${urgencyStyle[urgency]}`}
                        >
                          {urgencyLabel[urgency]}
                        </span>
                      </span>
                      <span className="mt-1 block text-sm text-slate-800">
                        {row.form_type}
                        {row.document_type ? ` · ${row.document_type}` : ""}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {row.requested_by ?? "Unknown"} · {row.department}
                      </span>
                      <span className="mt-1 block text-xs text-slate-600">
                        {row.date_needed
                          ? `Needed ${formatDate(row.date_needed)} · ${dueText(days)}`
                          : "No date needed"}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        Filed {formatDate(row.date_filed)} ·{" "}
                        {amountText(row, amount)}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>

            <div className="min-w-0 rounded-md border border-slate-300 bg-white p-6">
              {!selected ? (
                <p className="text-sm text-slate-500">
                  Choose a request from the list to review it.
                </p>
              ) : (
                <div className="space-y-8">
                  <RequestSummary key={selected.id} id={selected.id} />

                  {/* Decision */}
                  <div className="border-t border-slate-200 pt-6">
                    <h3 className="text-sm font-semibold text-slate-800">
                      Your decision
                    </h3>

                    {needsBudget && (
                      <div className="mt-4 rounded-md border border-slate-300 bg-slate-50 p-4">
                        <p className="text-sm font-medium text-slate-800">
                          Approved budget (Logistics Head)
                        </p>
                        <div className="mt-3 grid gap-4 md:grid-cols-3">
                          <div>
                            <label
                              htmlFor="costPerPax"
                              className="mb-1 block text-xs text-slate-500"
                            >
                              Cost per person (PHP)
                            </label>
                            <input
                              id="costPerPax"
                              type="number"
                              min={0}
                              step="0.01"
                              value={costPerPax}
                              onChange={(e) => setCostPerPax(e.target.value)}
                              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#003B7A] focus:outline-none"
                            />
                            <p className="mt-1 text-xs text-slate-500">
                              Required when approving
                            </p>
                          </div>
                          <div className="flex items-end">
                            <p className="text-sm text-slate-600">
                              Number of people:{" "}
                              <span className="font-semibold text-slate-800">
                                {pax}
                              </span>
                            </p>
                          </div>
                          <div className="flex items-end">
                            <p className="text-sm text-slate-600">
                              Total cost:{" "}
                              <span className="font-semibold text-[#003B7A]">
                                {peso.format(budgetTotal)}
                              </span>
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    <label
                      htmlFor="remarks"
                      className="mb-1 mt-4 block text-sm font-medium text-slate-700"
                    >
                      Remarks{" "}
                      <span className="font-normal text-slate-500">
                        (required when rejecting)
                      </span>
                    </label>
                    <textarea
                      id="remarks"
                      maxLength={500}
                      rows={3}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#003B7A] focus:outline-none"
                    />

                    {decisionError && (
                      <p className="mt-3 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {decisionError}
                      </p>
                    )}

                    <div className="mt-4 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => void decide("Approved")}
                        disabled={deciding}
                        className="rounded-md border border-green-700 bg-white px-6 py-2.5 text-sm font-semibold text-green-700 transition hover:bg-green-700 hover:text-white disabled:opacity-60"
                      >
                        {deciding ? "Saving..." : "Approve"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void decide("Rejected")}
                        disabled={deciding}
                        className="rounded-md border border-red-600 bg-white px-6 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-600 hover:text-white disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
"use client";

import { useCallback, useEffect, useState } from "react";
import RequestSummary from "../_components/RequestSummary";
import { supabase } from "../../../lib/supabase/client";

type LogEntry = {
  stage: string;
  decision: string;
  by: string;
};

type HistoryRow = {
  id: string;
  requisition_id: string;
  stage_name: string;
  status: string;
  remarks: string | null;
  acted_at: string | null;
  requisitions: {
    control_number: string | null;
    form_type: string;
    department: string;
    requested_by: string | null;
    overall_status: string;
    assigned_department: string | null;
    processing_log: LogEntry[] | null;
  } | null;
};

type ResultFilter = "All" | "Approved" | "Rejected";
const resultFilters: ResultFilter[] = ["All", "Approved", "Rejected"];

const formTypes = [
  "All forms",
  "Requisition Form",
  "Food Allowance Request",
  "Library Requisition",
];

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

// What happened to the request after this person signed it
function nowLine(row: HistoryRow) {
  const req = row.requisitions;
  if (!req) return "";
  if (req.overall_status === "Approved") return "Now: fully approved";
  if (req.overall_status === "Rejected") return "Now: rejected";
  return `Now: with ${req.assigned_department ?? "the next office"}`;
}

// A decision can be cancelled only while it is still the latest entry in the
// request's history. The database checks this again when the button is used.
function isLatestDecision(row: HistoryRow, myName: string) {
  const log = row.requisitions?.processing_log;
  if (!log || log.length === 0 || !myName) return false;
  const last = log[log.length - 1];
  return (
    last.by === myName &&
    last.stage === row.stage_name &&
    last.decision === row.status
  );
}

const tabClass = (active: boolean) =>
  `rounded-md px-4 py-2 text-sm font-semibold transition ${
    active
      ? "bg-[#003B7A] text-white"
      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
  }`;

const inputClass =
  "rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#003B7A] focus:outline-none";

export default function HistoryPage() {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [myName, setMyName] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  const [result, setResult] = useState<ResultFilter>("All");
  const [formType, setFormType] = useState("All forms");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<HistoryRow | null>(null);

  // Cancel-decision box
  const [confirming, setConfirming] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  const load = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setLoading(false);
      return;
    }

    const [approvalsResult, nameResult] = await Promise.all([
      supabase
        .from("approvals")
        .select(
          "id, requisition_id, stage_name, status, remarks, acted_at, requisitions(control_number, form_type, department, requested_by, overall_status, assigned_department, processing_log)"
        )
        .eq("approver_id", userData.user.id)
        .order("acted_at", { ascending: false })
        .limit(200),
      supabase
        .from("users")
        .select("first_name, last_name")
        .eq("id", userData.user.id)
        .single(),
    ]);

    if (approvalsResult.error) {
      setErrorMessage("Could not load your history. Please try again.");
    } else {
      setErrorMessage("");
      setRows((approvalsResult.data ?? []) as unknown as HistoryRow[]);
    }

    if (nameResult.data) {
      setMyName(
        `${nameResult.data.first_name} ${nameResult.data.last_name}`.trim()
      );
    }
    setLoading(false);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  // Open with the right filter when arriving from a dashboard card
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("result");
    if (wanted && (resultFilters as string[]).includes(wanted)) {
      setResult(wanted as ResultFilter);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  function selectRow(row: HistoryRow | null) {
    setSelected(row);
    setConfirming(false);
    setCancelReason("");
    setCancelError("");
  }

  async function handleCancel() {
    if (!selected) return;

    setCancelError("");
    setCancelling(true);

    const { error } = await supabase.rpc("cancel_last_decision", {
      p_requisition_id: selected.requisition_id,
      p_reason: cancelReason,
    });

    if (error) {
      setCancelError(error.message);
      setCancelling(false);
      return;
    }

    const control = selected.requisitions?.control_number ?? "the request";
    const wasApproval = selected.status === "Approved";
    setNotice(
      `Your ${wasApproval ? "approval" : "rejection"} of ${control} was cancelled. It is back in your Approvals queue.`
    );
    setCancelling(false);
    selectRow(null);
    await load();
  }

  const approvedCount = rows.filter((r) => r.status === "Approved").length;
  const rejectedCount = rows.filter((r) => r.status === "Rejected").length;
  const counts: Record<ResultFilter, number> = {
    All: rows.length,
    Approved: approvedCount,
    Rejected: rejectedCount,
  };

  const query = search.trim().toLowerCase();
  const shown = rows.filter((r) => {
    if (result !== "All" && r.status !== result) return false;
    if (formType !== "All forms" && r.requisitions?.form_type !== formType) {
      return false;
    }
    if (query) {
      const haystack = [
        r.requisitions?.control_number,
        r.requisitions?.requested_by,
        r.requisitions?.department,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const selectedCanCancel = selected
    ? isLatestDecision(selected, myName)
    : false;
  const selectedWord = selected?.status === "Rejected" ? "rejection" : "approval";

  return (
    <section className="p-8">
      {/* Page heading */}
      <div className="mb-6">
        <h1 className="font-serif text-3xl text-[#003B7A]">History</h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          The forms you have signed, approved or rejected. Click one to see
          its full summary.
        </p>
      </div>

      {errorMessage && (
        <p className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </p>
      )}

      {notice && (
        <p className="mb-6 rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          {notice}
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading your history...</p>
      ) : rows.length === 0 ? (
        <div className="rounded-md border border-slate-300 bg-white px-6 py-8 text-sm text-slate-600">
          You have not approved or rejected any requests yet.
        </div>
      ) : (
        <>
          {/* Filters */}
          <div className="mb-4 flex flex-wrap gap-2">
            {resultFilters.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setResult(name);
                  selectRow(null);
                }}
                className={tabClass(result === name)}
              >
                {name} ({counts[name]})
              </button>
            ))}
          </div>

          <div className="mb-6 flex flex-wrap gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                selectRow(null);
              }}
              placeholder="Search control number, name, or department"
              className={`${inputClass} w-full max-w-sm`}
            />
            <select
              value={formType}
              onChange={(e) => {
                setFormType(e.target.value);
                selectRow(null);
              }}
              className={inputClass}
            >
              {formTypes.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
            {/* Left: list */}
            <ul className="h-fit divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-300 bg-slate-50">
              {shown.length === 0 ? (
                <li className="px-4 py-4 text-sm text-slate-500">
                  Nothing matches these filters.
                </li>
              ) : (
                shown.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => selectRow(row)}
                      className={`block w-full border-l-4 px-4 py-4 text-left transition ${
                        selected?.id === row.id
                          ? "border-[#FFC72C] bg-white"
                          : "border-transparent hover:bg-white/70"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#003B7A]">
                          {row.requisitions?.control_number ?? "Request"}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-semibold ${
                            row.status === "Approved"
                              ? "bg-green-100 text-green-800"
                              : "bg-red-100 text-red-800"
                          }`}
                        >
                          {row.status}
                        </span>
                      </span>
                      <span className="mt-1 block text-sm text-slate-800">
                        {row.requisitions?.form_type}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {row.requisitions?.requested_by ?? "Unknown"} ·{" "}
                        {row.requisitions?.department}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {row.stage_name} · {formatDate(row.acted_at)}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {nowLine(row)}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>

            {/* Right: summary */}
            <div className="min-w-0 rounded-md border border-slate-300 bg-white p-6">
              {!selected ? (
                <p className="text-sm text-slate-500">
                  Showing {shown.length} of {rows.length}. Choose a form to see
                  its summary.
                </p>
              ) : (
                <div className="space-y-6">
                  <div
                    className={`rounded-md border px-4 py-3 text-sm ${
                      selected.status === "Approved"
                        ? "border-green-300 bg-green-50 text-green-800"
                        : "border-red-300 bg-red-50 text-red-700"
                    }`}
                  >
                    <p className="font-semibold">
                      You {selected.status.toLowerCase()} this at{" "}
                      {selected.stage_name} on {formatDate(selected.acted_at)}.
                    </p>
                    {selected.remarks && (
                      <p className="mt-1">Remarks: {selected.remarks}</p>
                    )}

                    {selectedCanCancel && !confirming && (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirming(true);
                          setCancelError("");
                        }}
                        className="mt-3 rounded-md border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        Cancel my {selectedWord}
                      </button>
                    )}

                    {!selectedCanCancel && (
                      <p className="mt-2 text-xs text-slate-600">
                        This can no longer be cancelled because another
                        reviewer has acted on the request since.
                      </p>
                    )}
                  </div>

                  {selectedCanCancel && confirming && (
                    <div className="rounded-md border border-slate-300 bg-slate-50 p-4">
                      <p className="text-sm font-semibold text-slate-800">
                        Cancel your {selectedWord} of{" "}
                        {selected.requisitions?.control_number}?
                      </p>
                      <p className="mt-1 text-sm text-slate-600">
                        The request goes back to {selected.stage_name} and your
                        signature is removed. You can then approve or reject it
                        again from Approvals. The requestor will be notified,
                        and the cancellation stays in the request&apos;s
                        history.
                      </p>
                      <label
                        htmlFor="cancelReason"
                        className="mt-3 block text-sm font-medium text-slate-700"
                      >
                        Reason (optional)
                      </label>
                      <textarea
                        id="cancelReason"
                        maxLength={500}
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        rows={2}
                        placeholder="Example: Approved by mistake"
                        className={`${inputClass} mt-1 w-full`}
                      />

                      {cancelError && (
                        <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                          {cancelError}
                        </p>
                      )}

                      <div className="mt-3 flex gap-3">
                        <button
                          type="button"
                          onClick={handleCancel}
                          disabled={cancelling}
                          className="rounded-md bg-[#003B7A] px-4 py-2 text-sm font-semibold text-white hover:brightness-125 disabled:opacity-60"
                        >
                          {cancelling
                            ? "Cancelling..."
                            : `Yes, cancel my ${selectedWord}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirming(false);
                            setCancelError("");
                          }}
                          disabled={cancelling}
                          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Keep it
                        </button>
                      </div>
                    </div>
                  )}

                  <RequestSummary
                    key={selected.requisition_id}
                    id={selected.requisition_id}
                  />
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
"use client";

import { useCallback, useEffect, useState } from "react";
import SpendingOutlook from "../_components/SpendingOutlook";
import { supabase } from "../../../lib/supabase/client";

type Count = {
  name: string;
  total: number;
  pending: number;
  approved: number;
  rejected: number;
};

type Summary = {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  waiting_at: { name: string; total: number }[];
  by_form: Count[];
  by_department: Count[];
};

type LogRow = {
  id: string;
  created_at: string;
  requisition_id: string | null;
  action: string;
  department: string | null;
  location: string | null;
};

function formatTime(iso: string) {
  return new Date(iso).toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function SummaryCard({
  label,
  value,
  note,
  tone,
}: Readonly<{
  label: string;
  value: number;
  note: string;
  tone: string;
}>) {
  return (
    <div className={`rounded-md border p-5 ${tone}`}>
      <p className="text-sm text-slate-700">{label}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-600">{note}</p>
    </div>
  );
}

function BreakdownTable({
  title,
  firstColumn,
  rows,
}: Readonly<{
  title: string;
  firstColumn: string;
  rows: Count[];
}>) {
  return (
    <div>
      <h2 className="text-lg font-bold text-slate-800">{title}</h2>
      <div className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-semibold">{firstColumn}</th>
              <th className="px-4 py-3 text-right font-semibold">Total</th>
              <th className="px-4 py-3 text-right font-semibold">Pending</th>
              <th className="px-4 py-3 text-right font-semibold">Approved</th>
              <th className="px-4 py-3 text-right font-semibold">Rejected</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name} className="border-b border-slate-100">
                <td className="px-4 py-3 font-medium text-slate-800">
                  {row.name}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">
                  {row.total}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">
                  {row.pending}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">
                  {row.approved}
                </td>
                <td className="px-4 py-3 text-right text-slate-700">
                  {row.rejected}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-6 text-center text-slate-500"
                >
                  No requests yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [controlNumbers, setControlNumbers] = useState<Record<string, string>>(
    {}
  );
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const load = useCallback(async () => {
    const [summaryResult, logsResult] = await Promise.all([
      supabase.rpc("request_summary"),
      supabase
        .from("audit_logs")
        .select("id, created_at, requisition_id, action, department, location")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (summaryResult.error || logsResult.error || !summaryResult.data) {
      setErrorMessage(
        "Could not load the report data. Please refresh the page."
      );
      setLoading(false);
      return;
    }

    const logRows = (logsResult.data ?? []) as LogRow[];

    // Look up the control numbers of just the requests in the activity log
    const ids = Array.from(
      new Set(
        logRows
          .map((log) => log.requisition_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    const numbers: Record<string, string> = {};
    if (ids.length > 0) {
      const { data } = await supabase
        .from("requisitions")
        .select("id, control_number")
        .in("id", ids);
      (data ?? []).forEach((row) => {
        numbers[row.id as string] = (row.control_number as string) ?? "";
      });
    }

    setSummary(summaryResult.data as Summary);
    setLogs(logRows);
    setControlNumbers(numbers);
    setErrorMessage("");
    setLoading(false);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void load();
  }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  return (
    <div className="p-4 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-[#003B7A]">Reports</h1>
          <div className="mt-3 h-0.5 w-12 bg-[#FFC72C]" />
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md border border-[#003B7A] bg-white px-4 py-2 text-sm font-semibold text-[#003B7A] transition hover:bg-[#003B7A] hover:text-white print:hidden"
        >
          Print / Save as PDF
        </button>
      </div>
      <p className="mt-3 text-sm text-slate-500">
        A read-only overview of all requests in the system and the latest
        activity.
      </p>

      {errorMessage && (
        <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {errorMessage}
        </p>
      )}

      {loading || !summary ? (
        <p className="mt-6 text-sm text-slate-500">
          {loading ? "Loading..." : ""}
        </p>
      ) : (
        <div className="mt-6 space-y-10">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="All requests"
              value={summary.total}
              note="Every request submitted"
              tone="border-slate-200 bg-white"
            />
            <SummaryCard
              label="Pending"
              value={summary.pending}
              note="Still moving through review"
              tone="border-amber-200 bg-amber-50"
            />
            <SummaryCard
              label="Approved"
              value={summary.approved}
              note="Passed every stage"
              tone="border-green-200 bg-green-50"
            />
            <SummaryCard
              label="Rejected"
              value={summary.rejected}
              note="Closed by a reviewer"
              tone="border-red-200 bg-red-50"
            />
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Spending outlook
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Automatic estimates from approved requests. They only recommend,
              and people decide.
            </p>
            <div className="mt-4">
              <SpendingOutlook />
            </div>
          </div>

          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Where pending requests are waiting
            </h2>
            <div className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Office</th>
                    <th className="px-4 py-3 text-right font-semibold">
                      Waiting requests
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {summary.waiting_at.map((office) => (
                    <tr key={office.name} className="border-b border-slate-100">
                      <td className="px-4 py-3 font-medium text-slate-800">
                        {office.name}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700">
                        {office.total}
                      </td>
                    </tr>
                  ))}
                  {summary.waiting_at.length === 0 && (
                    <tr>
                      <td
                        colSpan={2}
                        className="px-4 py-6 text-center text-slate-500"
                      >
                        No pending requests.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <BreakdownTable
            title="By form type"
            firstColumn="Form"
            rows={summary.by_form}
          />

          <BreakdownTable
            title="By department"
            firstColumn="Department"
            rows={summary.by_department}
          />

          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Recent activity
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              The latest {logs.length} entries from the audit log.
            </p>
            <div className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">When</th>
                    <th className="px-4 py-3 font-semibold">Control no.</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Department</th>
                    <th className="px-4 py-3 font-semibold">Location</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b border-slate-100 align-top"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatTime(log.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">
                        {(log.requisition_id &&
                          controlNumbers[log.requisition_id]) ||
                          "-"}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{log.action}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.department || "-"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.location || "-"}
                      </td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-6 text-center text-slate-500"
                      >
                        No activity recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
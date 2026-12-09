"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type Row = {
  id: string;
  control_number: string | null;
  form_type: string;
  document_type: string | null;
  department: string;
  overall_status: string;
  assigned_department: string | null;
  date_filed: string | null;
  date_needed: string | null;
  general_requisition_requests: { total_amount: number }[] | null;
  food_allowance_requests: { purpose_specification: string }[] | null;
  library_requisition_requests: { total_amount: number }[] | null;
};

type Decision = {
  requisition_id: string;
  stage_name: string;
  status: string;
  remarks: string | null;
  acted_at: string | null;
};

type FilterName = "All" | "Pending" | "Approved" | "Rejected";
const filterNames: FilterName[] = ["All", "Pending", "Approved", "Rejected"];

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

const waitingLabel: Record<string, string> = {
  "Department Head": "Waiting for Department Head",
  Finance: "Waiting for Finance (budget review)",
  Logistics: "Waiting for Logistics (processing)",
};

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

function details(row: Row) {
  if (row.form_type === "Requisition Form") {
    const total = Number(row.general_requisition_requests?.[0]?.total_amount) || 0;
    return `${row.document_type ?? "Requisition"} · ${peso.format(total)}`;
  }
  if (row.form_type === "Food Allowance Request") {
    return row.food_allowance_requests?.[0]?.purpose_specification ?? "-";
  }
  if (row.form_type === "Library Requisition") {
    const total = Number(row.library_requisition_requests?.[0]?.total_amount) || 0;
    return `Books · ${peso.format(total)}`;
  }
  return "-";
}

function progressLine(row: Row) {
  if (row.overall_status === "Approved") return "Completed";
  if (row.overall_status === "Rejected") return "Closed";
  const office = row.assigned_department ?? "";
  return waitingLabel[office] ?? "Waiting for review";
}

function displayStatus(row: Row, decisions: Decision[]) {
  if (row.overall_status === "Approved") return "Approved";
  if (row.overall_status === "Rejected") return "Rejected";
  if (decisions.some((d) => d.status === "Approved")) return "In progress";
  return "Pending";
}

function statusStyle(label: string) {
  switch (label) {
    case "Approved":
      return "bg-green-100 text-green-800";
    case "Rejected":
      return "bg-red-100 text-red-800";
    case "In progress":
      return "bg-blue-100 text-blue-800";
    default:
      return "bg-amber-100 text-amber-800";
  }
}

const tabClass = (active: boolean) =>
  `rounded-md px-4 py-2 text-sm font-semibold transition ${
    active
      ? "bg-[#003B7A] text-white"
      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
  }`;

export default function MyRequestsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [decisions, setDecisions] = useState<Record<string, Decision[]>>({});
  const [filter, setFilter] = useState<FilterName>("All");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  // Open with the right filter when arriving from a dashboard card
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("status");
    if (wanted && (filterNames as string[]).includes(wanted)) {
      setFilter(wanted as FilterName);
    }
  }, []);

  useEffect(() => {
    async function loadRequests() {
      // 1. Who is signed in?
      const { data: userData } = await supabase.auth.getUser();

      if (!userData.user) {
        setLoading(false);
        return;
      }

      // 2. Get only this user's requests, newest first
      const { data, error } = await supabase
        .from("requisitions")
        .select(
          "id, control_number, form_type, document_type, department, overall_status, assigned_department, date_filed, date_needed, general_requisition_requests(total_amount), food_allowance_requests(purpose_specification), library_requisition_requests(total_amount)"
        )
        .eq("requestor_id", userData.user.id)
        .order("created_at", { ascending: false });

      if (error) {
        setErrorMessage("Could not load your requests. Please try again.");
        setLoading(false);
        return;
      }

      const list = (data ?? []) as unknown as Row[];
      setRows(list);

      // 3. Get the decisions made on those requests
      if (list.length > 0) {
        const { data: decisionRows } = await supabase
          .from("approvals")
          .select("requisition_id, stage_name, status, remarks, acted_at")
          .in(
            "requisition_id",
            list.map((r) => r.id)
          )
          .order("acted_at", { ascending: true });

        const grouped: Record<string, Decision[]> = {};
        (decisionRows ?? []).forEach((d) => {
          if (!grouped[d.requisition_id]) grouped[d.requisition_id] = [];
          grouped[d.requisition_id].push(d);
        });
        setDecisions(grouped);
      }

      setLoading(false);
    }

    loadRequests();
  }, []);

  const counts: Record<FilterName, number> = {
    All: rows.length,
    Pending: rows.filter((r) => r.overall_status === "Pending").length,
    Approved: rows.filter((r) => r.overall_status === "Approved").length,
    Rejected: rows.filter((r) => r.overall_status === "Rejected").length,
  };

  const shown = rows.filter(
    (r) => filter === "All" || r.overall_status === filter
  );

  return (
    <section className="p-8">
      {/* Page heading */}
      <div className="mb-8 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl text-[#003B7A]">My Requests</h1>
          <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
          <p className="mt-3 text-sm text-slate-500">
            The requests you have submitted and where they are now. Click a
            request to see its full summary.
          </p>
        </div>

        <Link
          href="/dashboard/requisitions/new"
          className="rounded-md bg-[#003B7A] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-125"
        >
          New request
        </Link>
      </div>

      {errorMessage && (
        <p className="mb-6 rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMessage}
        </p>
      )}

      {/* Filters */}
      {!loading && rows.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {filterNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setFilter(name)}
              className={tabClass(filter === name)}
            >
              {name} ({counts[name]})
            </button>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-md border border-slate-300 bg-white">
        {loading ? (
          <p className="px-6 py-8 text-sm text-slate-500">
            Loading your requests...
          </p>
        ) : rows.length === 0 ? (
          <p className="px-6 py-8 text-sm text-slate-600">
            You have not submitted any requests yet.{" "}
            <Link
              href="/dashboard/requisitions/new"
              className="font-semibold text-[#003B7A] underline"
            >
              Create one
            </Link>
          </p>
        ) : shown.length === 0 ? (
          <p className="px-6 py-8 text-sm text-slate-600">
            You have no {filter.toLowerCase()} requests.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-300 bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Control no.</th>
                  <th className="px-5 py-3 font-semibold">Type</th>
                  <th className="px-5 py-3 font-semibold">Department</th>
                  <th className="px-5 py-3 font-semibold">Details</th>
                  <th className="px-5 py-3 font-semibold">Progress</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold">Filed</th>
                  <th className="px-5 py-3 font-semibold">Needed</th>
                  <th className="px-5 py-3 font-semibold"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {shown.map((row) => {
                  const rowDecisions = decisions[row.id] ?? [];
                  const last = rowDecisions[rowDecisions.length - 1];
                  const label = displayStatus(row, rowDecisions);
                  const href = `/dashboard/requisitions/${row.id}`;

                  return (
                    <tr key={row.id} className="align-top hover:bg-slate-50">
                      <td className="px-5 py-3 font-semibold text-[#003B7A]">
                        <Link href={href} className="hover:underline">
                          {row.control_number ?? "-"}
                        </Link>
                      </td>
                      <td className="px-5 py-3 text-slate-700">
                        {row.form_type}
                      </td>
                      <td className="px-5 py-3 text-slate-700">
                        {row.department}
                      </td>
                      <td className="max-w-xs truncate px-5 py-3 text-slate-600">
                        {details(row)}
                      </td>
                      <td className="px-5 py-3">
                        <p className="text-slate-800">{progressLine(row)}</p>
                        {last && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {last.status} by {last.stage_name} ·{" "}
                            {formatDate(last.acted_at)}
                            {last.status === "Rejected" && last.remarks
                              ? ` · Reason: ${last.remarks}`
                              : ""}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded px-2 py-1 text-xs font-semibold ${statusStyle(
                            label
                          )}`}
                        >
                          {label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {formatDate(row.date_filed)}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {formatDate(row.date_needed)}
                      </td>
                      <td className="px-5 py-3">
                        <Link
                          href={href}
                          className="whitespace-nowrap font-semibold text-[#003B7A] hover:underline"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type Spending = {
  month: string;
  monthly: { month: string; total: number; count: number }[];
  by_department: { department: string; total: number; count: number }[];
  pending: { stage: string; count: number; total: number; no_figure: number }[];
  this_month_total: number;
  average: { months: number; amount: number } | null;
};

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

// "2026-11" -> "Nov 2026"
function monthLabel(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-PH", {
    month: "short",
    year: "numeric",
  });
}

function MoneyCard({
  label,
  value,
  note,
  tone,
}: Readonly<{
  label: string;
  value: string;
  note: string;
  tone: string;
}>) {
  return (
    <div className={`rounded-md border p-5 ${tone}`}>
      <p className="text-sm text-slate-700">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-600">{note}</p>
    </div>
  );
}

function BarRow({
  label,
  value,
  max,
  note,
}: Readonly<{ label: string; value: number; max: number; note: string }>) {
  const width = max > 0 && value > 0 ? Math.max(2, (value / max) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium text-slate-800">{label}</span>
        <span className="text-slate-700">
          {peso.format(value)}{" "}
          <span className="text-xs text-slate-500">{note}</span>
        </span>
      </div>
      <div className="mt-1 h-2 rounded bg-slate-100">
        <div
          className="h-2 rounded bg-[#003B7A]"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

function SpendingBody({ spending }: Readonly<{ spending: Spending }>) {
  const pendingTotal = spending.pending.reduce((sum, p) => sum + p.total, 0);
  const pendingCount = spending.pending.reduce((sum, p) => sum + p.count, 0);
  const noFigure = spending.pending.reduce((sum, p) => sum + p.no_figure, 0);

  const projected = spending.this_month_total + pendingTotal;
  const average = spending.average;
  const percent =
    average && average.amount > 0
      ? Math.round(((projected - average.amount) / average.amount) * 100)
      : null;
  const high = percent !== null && percent > 25;

  const maxMonth = Math.max(0, ...spending.monthly.map((m) => m.total));
  const maxDepartment = Math.max(
    0,
    ...spending.by_department.map((d) => d.total)
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MoneyCard
          label="Approved this month"
          value={peso.format(spending.this_month_total)}
          note={`Finished approval in ${monthLabel(spending.month)}`}
          tone="border-green-200 bg-green-50"
        />
        <MoneyCard
          label="A typical month"
          value={average ? peso.format(average.amount) : "Not enough history"}
          note={
            average
              ? `Average of the last ${average.months} complete months`
              : "Needs at least two complete months of approved requests"
          }
          tone="border-slate-200 bg-white"
        />
        <MoneyCard
          label="Waiting in review"
          value={peso.format(pendingTotal)}
          note={`${pendingCount} pending request${pendingCount === 1 ? "" : "s"}`}
          tone="border-amber-200 bg-amber-50"
        />
      </div>

      <div
        className={`rounded-md border px-4 py-3 text-sm ${
          high
            ? "border-amber-300 bg-amber-50 text-amber-900"
            : "border-slate-200 bg-white text-slate-700"
        }`}
      >
        <p className="font-semibold">Spending impact</p>
        {average && percent !== null ? (
          <p className="mt-1">
            If every request now in review is approved, spending for this month
            would reach <strong>{peso.format(projected)}</strong>. That is{" "}
            <strong>
              {Math.abs(percent)}% {percent >= 0 ? "above" : "below"}
            </strong>{" "}
            a typical month ({peso.format(average.amount)}).
          </p>
        ) : (
          <p className="mt-1">
            If every request now in review is approved, spending for this month
            would reach <strong>{peso.format(projected)}</strong>. There is not
            enough history yet to compare it with a typical month.
          </p>
        )}
        {noFigure > 0 && (
          <p className="mt-1 text-xs">
            {noFigure} food allowance request{noFigure === 1 ? " has" : "s have"}{" "}
            no cost figure yet, so {noFigure === 1 ? "it is" : "they are"} not
            counted.
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-md border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-800">
            Approved spending, last 6 months
          </h3>
          <div className="mt-4 space-y-3">
            {spending.monthly.map((m) => (
              <BarRow
                key={m.month}
                label={monthLabel(m.month)}
                value={m.total}
                max={maxMonth}
                note={`(${m.count} request${m.count === 1 ? "" : "s"})`}
              />
            ))}
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-800">
            Approved spending by who pays (Charge to), last 6 months
          </h3>
          <div className="mt-4 space-y-3">
            {spending.by_department.length === 0 ? (
              <p className="text-sm text-slate-500">
                No approved spending yet.
              </p>
            ) : (
              spending.by_department.map((d) => (
                <BarRow
                  key={d.department}
                  label={d.department}
                  value={d.total}
                  max={maxDepartment}
                  note={`(${d.count} request${d.count === 1 ? "" : "s"})`}
                />
              ))
            )}
          </div>
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-800">
          Money waiting in review, by office
        </h3>
        <div className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Waiting at</th>
                <th className="px-4 py-3 text-right font-semibold">Requests</th>
                <th className="px-4 py-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {spending.pending.map((p) => (
                <tr key={p.stage} className="border-b border-slate-100">
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {p.stage}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {p.count}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">
                    {peso.format(p.total)}
                  </td>
                </tr>
              ))}
              {spending.pending.length === 0 && (
                <tr>
                  <td
                    colSpan={3}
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
    </div>
  );
}

export default function SpendingOutlook() {
  const [spending, setSpending] = useState<Spending | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("spending_report");
    if (error || !data) {
      setSpending(null);
    } else {
      setSpending(data as Spending);
    }
    setLoading(false);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void load();
  }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (loading) {
    return <p className="text-sm text-slate-500">Loading...</p>;
  }

  if (!spending) {
    return (
      <p className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
        The spending figures are only available to Finance, the Executive
        Director, and Logistics, or could not be loaded.
      </p>
    );
  }

  return <SpendingBody spending={spending} />;
}
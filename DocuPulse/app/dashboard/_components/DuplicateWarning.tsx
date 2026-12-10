"use client";

export type DuplicateMatch = {
  control_number: string | null;
  date_filed: string | null;
  overall_status: string;
  assigned_department: string | null;
};

function formatDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return date.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function whereNow(match: DuplicateMatch) {
  if (match.overall_status === "Approved") return "fully approved";
  if (match.overall_status === "Rejected") return "rejected";
  return `with ${match.assigned_department ?? "the next office"}`;
}

export default function DuplicateWarning({
  matches,
  submitting,
  onConfirm,
  onCancel,
}: Readonly<{
  matches: DuplicateMatch[];
  submitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}>) {
  return (
    <div
      role="alert"
      className="rounded-md border border-amber-300 bg-amber-50 p-4"
    >
      <p className="text-sm font-semibold text-amber-900">
        This looks like a request you already filed
      </p>
      <p className="mt-1 text-sm text-amber-900">
        You filed a similar request in the last 14 days:
      </p>

      <ul className="mt-2 space-y-1">
        {matches.map((match) => (
          <li
            key={match.control_number ?? match.date_filed}
            className="text-sm text-amber-900"
          >
            <span className="font-semibold">{match.control_number}</span>
            {", filed "}
            {formatDate(match.date_filed)}
            {", "}
            {whereNow(match)}
          </li>
        ))}
      </ul>

      <p className="mt-3 text-sm text-amber-900">
        Are you sure you want to submit it again?
      </p>

      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-md border border-amber-400 bg-white px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
        >
          Go back and check
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={submitting}
          className="rounded-md bg-[#003B7A] px-4 py-2 text-sm font-semibold text-white hover:brightness-125 disabled:opacity-60"
        >
          {submitting ? "Submitting..." : "Submit anyway"}
        </button>
      </div>
    </div>
  );
}

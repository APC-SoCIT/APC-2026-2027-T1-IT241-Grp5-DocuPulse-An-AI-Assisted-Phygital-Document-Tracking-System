"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabase/client";
import RequestFlags from "./RequestFlags";
import RequestTags from "./RequestTags";
import RequestAttachments from "./RequestAttachments";
import RoutingSuggestion from "./RoutingSuggestion";

type LogEntry = {
  at?: string;
  event?: string;
  stage?: string;
  decision?: string;
  by?: string;
  remarks?: string | null;
};

type GeneralItem = {
  id: string;
  qty: number;
  unit_cost: number;
  total_cost: number;
  particulars_purpose: string;
  created_at: string;
};

type General = {
  id: string;
  requisition_type: string;
  related_po_number: string | null;
  total_amount: number;
  general_requisition_items: GeneralItem[] | null;
};

type LibraryItem = {
  id: string;
  book_title_author_edition: string;
  subject_course: string | null;
  location_class_ref: string | null;
  copies_on_hand: number;
  copies_requested: number;
  unit_cost: number;
  total_cost: number;
  created_at: string;
};

type Library = {
  id: string;
  verified_by_chief_librarian: string | null;
  purchase_order_number: string | null;
  vendor_publisher_info: string | null;
  total_amount: number;
  library_requisition_items: LibraryItem[] | null;
};

type Food = {
  id: string;
  has_breakfast: boolean;
  has_lunch: boolean;
  has_dinner: boolean;
  has_snack: boolean;
  beverage_coffee: boolean;
  beverage_water: boolean;
  beverage_other: string | null;
  venue: string;
  time_from: string | null;
  time_to: string | null;
  serving_time: string | null;
  internal_participants: number;
  external_participants: number;
  purpose_specification: string;
  cost_per_pax: number | null;
  logistics_head_approved_by: string | null;
};

type Detail = {
  id: string;
  control_number: string | null;
  form_type: string;
  document_type: string | null;
  department: string;
  charge_to_department: string | null;
  requested_by: string | null;
  date_filed: string | null;
  date_needed: string | null;
  overall_status: string;
  assigned_department: string | null;
  requested_by_signature_date: string | null;
  verified_by: string | null;
  verified_by_signature_date: string | null;
  executive_director_by: string | null;
  executive_director_by_date: string | null;
  funding_assured_by: string | null;
  funding_assured_by_date: string | null;
  approved_by: string | null;
  approved_by_date: string | null;
  requester_remarks: string | null;
  special_instructions: string | null;
  processing_log: LogEntry[] | null;
  route_stages: string[] | null;
  general_requisition_requests: General[] | null;
  library_requisition_requests: Library[] | null;
  food_allowance_requests: Food[] | null;
};

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

// Works for both dates ("2026-11-19") and timestamps
function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return date.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(value: string | undefined) {
  if (!value) return "-";
  return new Date(value).toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// "14:30:00" -> "2:30 PM"
function formatTime(value: string | null) {
  if (!value) return "-";
  const [h, m] = value.split(":");
  const hour = Number(h);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${m} ${suffix}`;
}

const waitingLabel: Record<string, string> = {
  "Department Head": "Waiting for Department Head",
  "Executive Director": "Waiting for Executive Director",
  Finance: "Waiting for Finance (budget review)",
  Logistics: "Waiting for Logistics (processing)",
};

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

function Field({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line text-sm text-slate-800">
        {value || "-"}
      </dd>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-slate-200 pt-6">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <div className="mt-3">{children}</div>
    </div>
  );
}

type SignatureState = "signed" | "waiting" | "rejected" | "notyet";

const signatureStyle: Record<
  SignatureState,
  { box: string; title: string; text: string }
> = {
  signed: {
    box: "border-green-300 bg-green-50",
    title: "text-green-900",
    text: "",
  },
  waiting: {
    box: "border-amber-300 bg-amber-50",
    title: "text-amber-900",
    text: "Waiting for signature",
  },
  rejected: {
    box: "border-red-300 bg-red-50",
    title: "text-red-800",
    text: "Rejected here",
  },
  notyet: {
    box: "border-slate-300 bg-slate-50",
    title: "text-slate-600",
    text: "Not yet",
  },
};

function Signature({
  label,
  name,
  date,
  state,
}: {
  label: string;
  name: string | null;
  date: string | null;
  state: SignatureState;
}) {
  const style = signatureStyle[state];
  return (
    <div className={`rounded-md border px-4 py-3 ${style.box}`}>
      <p className="text-xs text-slate-600">{label}</p>
      <p className={`mt-1 text-sm font-semibold ${style.title}`}>
        {state === "signed" ? `✓ ${name ?? ""}` : style.text}
      </p>
      <p className="text-xs text-slate-600">
        {state === "signed" ? formatDate(date) : ""}
      </p>
    </div>
  );
}

// Keep the entered order (stable sort on created_at)
function byCreated<T extends { created_at: string }>(list: T[] | null) {
  return [...(list ?? [])].sort((a, b) =>
    a.created_at.localeCompare(b.created_at)
  );
}

export default function RequestSummary({
  id,
  showBack = false,
}: {
  id: string;
  showBack?: boolean;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    async function load() {
      setErrorMessage("");

      const { data, error } = await supabase
        .from("requisitions")
        .select(
          "*, general_requisition_requests(*, general_requisition_items(*)), library_requisition_requests(*, library_requisition_items(*)), food_allowance_requests(*)"
        )
        .eq("id", id)
        .maybeSingle();

      if (error) {
        setErrorMessage("Could not load this request. Please try again.");
        setDetail(null);
      } else {
        setDetail((data as unknown as Detail) ?? null);
      }
      setLoading(false);
    }

    load();
  }, [id, reloadKey]);

  if (loading) {
    return <p className="text-sm text-slate-500">Loading the request...</p>;
  }

  if (errorMessage) {
    return (
      <p className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
        {errorMessage}
      </p>
    );
  }

  if (!detail) {
    return (
      <p className="rounded-md border border-slate-300 bg-white px-4 py-3 text-sm text-slate-600">
        This request does not exist, or you do not have access to it.
      </p>
    );
  }

  const log = detail.processing_log ?? [];
  const approvedAny = log.some((entry) => entry.decision === "Approved");
  const statusLabel =
    detail.overall_status === "Approved"
      ? "Approved"
      : detail.overall_status === "Rejected"
        ? "Rejected"
        : approvedAny
          ? "In progress"
          : "Pending";

  const progress =
    detail.overall_status === "Approved"
      ? "Completed"
      : detail.overall_status === "Rejected"
        ? "Closed"
        : (waitingLabel[detail.assigned_department ?? ""] ??
          "Waiting for review");

  const general = detail.general_requisition_requests?.[0];
  const library = detail.library_requisition_requests?.[0];
  const food = detail.food_allowance_requests?.[0];
  const isStock = detail.document_type === "Issue from stock";
 // Only the offices that are part of this request's route get a signature box
  // (older requests without a saved route show every box)
  const route = detail.route_stages;
  const inRoute = (stage: string) => !route || route.includes(stage);

    // Where a rejection happened (if the request was rejected)
  const rejectedStage =
    detail.overall_status === "Rejected"
      ? ([...log].reverse().find((entry) => entry.decision === "Rejected")
          ?.stage ?? null)
      : null;

  // The colour of each signature box
  const stateFor = (stage: string, name: string | null): SignatureState => {
    if (name) return "signed";
    if (detail.overall_status === "Rejected") {
      return rejectedStage === stage ? "rejected" : "notyet";
    }
    if (
      detail.overall_status === "Pending" &&
      detail.assigned_department === stage
    ) {
      return "waiting";
    }
    return "notyet";
  };

  const generalItems = byCreated(general?.general_requisition_items ?? null);
  const libraryItems = byCreated(library?.library_requisition_items ?? null);

  return (
    <div className="space-y-6">
      {showBack && (
        <button
          type="button"
          onClick={() => router.back()}
          className="text-sm text-slate-500 hover:text-[#003B7A] hover:underline"
        >
          ← Back
        </button>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold text-[#003B7A]">
            {detail.control_number ?? "Request"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {detail.form_type}
            {detail.document_type ? ` · ${detail.document_type}` : ""}
          </p>
        </div>
        <div className="text-right">
          <span
            className={`rounded px-2 py-1 text-xs font-semibold ${statusStyle(
              statusLabel
            )}`}
          >
            {statusLabel}
          </span>
          <p className="mt-2 text-sm text-slate-600">{progress}</p>
          <Link
            href={`/dashboard/requisitions/${detail.id}/print`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block rounded-md border border-[#003B7A] bg-white px-3 py-1.5 text-sm font-semibold text-[#003B7A] hover:bg-slate-50"
          >
            Print slip
          </Link>
        </div>
      </div>
      
      <RequestFlags id={detail.id} />
      <RoutingSuggestion
        id={detail.id}
        onChanged={() => setReloadKey((k) => k + 1)}
      />
      <RequestTags id={detail.id} />
      
      {/* Basic details */}
      <dl className="grid gap-4 md:grid-cols-3">
        <Field label="Requested by" value={detail.requested_by} />
        <Field label="Department" value={detail.department} />
        <Field
          label="Charged to (Department/Unit)"
          value={detail.charge_to_department}
        />
        <Field label="Date filed" value={formatDate(detail.date_filed)} />
        <Field
          label="Date needed"
          value={detail.date_needed ? formatDate(detail.date_needed) : null}
        />
      </dl>

      {/* Requisition Form */}
      {detail.form_type === "Requisition Form" && (
        <Section title={isStock ? "Items (issued from stock)" : "Items"}>
          {isStock && (
            <p className="mb-3 text-sm text-slate-600">
              These items are requested from the office stock, so no cost is
              involved. Logistics confirms they are available before approving.
            </p>
          )}
          {generalItems.length === 0 ? (
            <p className="text-sm text-slate-500">No items were saved.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-300">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-300 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Qty</th>
                    <th className="px-4 py-2 font-semibold">
                      Particulars / Purpose
                    </th>
                    {!isStock && (
                      <>
                        <th className="px-4 py-2 text-right font-semibold">
                          Unit cost
                        </th>
                        <th className="px-4 py-2 text-right font-semibold">
                          Total cost
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {generalItems.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-2 text-slate-700">{item.qty}</td>
                      <td className="px-4 py-2 text-slate-800">
                        {item.particulars_purpose}
                      </td>
                      {!isStock && (
                        <>
                          <td className="px-4 py-2 text-right text-slate-700">
                            {peso.format(Number(item.unit_cost) || 0)}
                          </td>
                          <td className="px-4 py-2 text-right text-slate-800">
                            {peso.format(Number(item.total_cost) || 0)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!isStock && (
            <p className="mt-3 text-right text-sm text-slate-600">
              Total:{" "}
              <span className="text-lg font-semibold text-[#003B7A]">
                {peso.format(Number(general?.total_amount) || 0)}
              </span>
            </p>
          )}
          {general?.related_po_number && (
            <dl className="mt-3">
              <Field
                label="For purchase, related PO number"
                value={general.related_po_number}
              />
            </dl>
          )}
        </Section>
      )}

      {/* Food Allowance */}
      {detail.form_type === "Food Allowance Request" && food && (
        <>
          <Section title="Event details">
            <dl className="grid gap-4 md:grid-cols-3">
              <Field label="Venue" value={food.venue} />
              <Field
                label="Time"
                value={`${formatTime(food.time_from)} to ${formatTime(food.time_to)}`}
              />
              <Field
                label="Serving time"
                value={food.serving_time ? formatTime(food.serving_time) : null}
              />
              <Field
                label="Meals"
                value={
                  [
                    food.has_breakfast && "Breakfast",
                    food.has_lunch && "Lunch",
                    food.has_dinner && "Dinner",
                  ]
                    .filter(Boolean)
                    .join(", ") || "None"
                }
              />
              <Field label="Snacks" value={food.has_snack ? "Yes (AM / PM)" : "None"} />
              <Field
                label="Beverage"
                value={
                  [
                    food.beverage_coffee && "Coffee",
                    food.beverage_water && "Water",
                    food.beverage_other,
                  ]
                    .filter(Boolean)
                    .join(", ") || "None"
                }
              />
              <Field
                label="Participants"
                value={`${food.internal_participants} internal, ${food.external_participants} external (${
                  food.internal_participants + food.external_participants
                } total)`}
              />
              <div className="md:col-span-2">
                <Field label="Purpose" value={food.purpose_specification} />
              </div>
            </dl>
          </Section>

          <Section title="Approved budget (Logistics Head)">
            {food.cost_per_pax === null ? (
              <p className="text-sm text-slate-500">
                To be filled in by the Logistics Head.
              </p>
            ) : (
              <dl className="grid gap-4 md:grid-cols-3">
                <Field
                  label="Cost per pax"
                  value={peso.format(Number(food.cost_per_pax))}
                />
                <Field
                  label="Number of pax"
                  value={String(
                    food.internal_participants + food.external_participants
                  )}
                />
                <Field
                  label="Total cost"
                  value={peso.format(
                    Number(food.cost_per_pax) *
                      (food.internal_participants + food.external_participants)
                  )}
                />
              </dl>
            )}
            <dl className="mt-3">
              <Field
                label="Approved by (Logistics Head)"
                value={food.logistics_head_approved_by ?? "Not yet"}
              />
            </dl>
          </Section>
        </>
      )}

      {/* Library Requisition */}
      {detail.form_type === "Library Requisition" && (
        <Section title="Books">
          {libraryItems.length === 0 ? (
            <p className="text-sm text-slate-500">No books were saved.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-slate-300">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-300 bg-slate-50 text-xs text-slate-600">
                  <tr>
                    <th className="px-4 py-2 font-semibold">
                      Title / Edition / Author / Published
                    </th>
                    <th className="px-4 py-2 font-semibold">Subject</th>
                    <th className="px-4 py-2 font-semibold">Ref / Text</th>
                    <th className="px-4 py-2 font-semibold">Inventory</th>
                    <th className="px-4 py-2 font-semibold">To buy</th>
                    <th className="px-4 py-2 text-right font-semibold">
                      Unit cost
                    </th>
                    <th className="px-4 py-2 text-right font-semibold">
                      Total cost
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {libraryItems.map((item) => (
                    <tr key={item.id} className="align-top">
                      <td className="px-4 py-2 text-slate-800">
                        {item.book_title_author_edition}
                      </td>
                      <td className="px-4 py-2 text-slate-700">
                        {item.subject_course ?? "-"}
                      </td>
                      <td className="px-4 py-2 text-slate-700">
                        {item.location_class_ref ?? "-"}
                      </td>
                      <td className="px-4 py-2 text-slate-700">
                        {item.copies_on_hand}
                      </td>
                      <td className="px-4 py-2 text-slate-700">
                        {item.copies_requested}
                      </td>
                      <td className="px-4 py-2 text-right text-slate-700">
                        {peso.format(Number(item.unit_cost) || 0)}
                      </td>
                      <td className="px-4 py-2 text-right text-slate-800">
                        {peso.format(Number(item.total_cost) || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-right text-sm text-slate-600">
            Total:{" "}
            <span className="text-lg font-semibold text-[#003B7A]">
              {peso.format(Number(library?.total_amount) || 0)}
            </span>
          </p>
          <dl className="mt-3 grid gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <Field
                label="Vendor / publisher information"
                value={library?.vendor_publisher_info}
              />
            </div>
            <Field
              label="Purchase order no."
              value={library?.purchase_order_number}
            />
            <Field
              label="Verified by the Chief Librarian"
              value={library?.verified_by_chief_librarian ?? "Not yet"}
            />
          </dl>
        </Section>
      )}

      {/* Remarks */}
      {(detail.requester_remarks || detail.special_instructions) && (
        <Section title="Notes from the requestor">
          <dl className="grid gap-4 md:grid-cols-2">
            {detail.requester_remarks && (
              <Field label="Remarks" value={detail.requester_remarks} />
            )}
            {detail.special_instructions && (
              <Field
                label="Special instructions"
                value={detail.special_instructions}
              />
            )}
          </dl>
        </Section>
      )}

        <RequestAttachments key={detail.id} requisitionId={detail.id} />
      {/* Signatures */}
      <Section title="Signatures">
        <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-green-300 bg-green-100" />
            Signed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-amber-300 bg-amber-100" />
            Waiting now
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-slate-300 bg-slate-100" />
            Not yet
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-red-300 bg-red-100" />
            Rejected
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Signature
            label="Requested by"
            name={detail.requested_by}
            date={detail.requested_by_signature_date}
            state="signed"
          />
          {inRoute("Department Head") && (
            <Signature
              label="Verified by (Department Head)"
              name={detail.verified_by}
              date={detail.verified_by_signature_date}
              state={stateFor("Department Head", detail.verified_by)}
            />
          )}
          {inRoute("Executive Director") && (
            <Signature
              label="Executive Director"
              name={detail.executive_director_by}
              date={detail.executive_director_by_date}
              state={stateFor("Executive Director", detail.executive_director_by)}
            />
          )}
          {inRoute("Finance") && (
            <Signature
              label="Funding assured by (Finance)"
              name={detail.funding_assured_by}
              date={detail.funding_assured_by_date}
              state={stateFor("Finance", detail.funding_assured_by)}
            />
          )}
          {inRoute("Logistics") && (
            <Signature
              label="Approved by (Logistics)"
              name={detail.approved_by}
              date={detail.approved_by_date}
              state={stateFor("Logistics", detail.approved_by)}
            />
          )}
        </div>
      </Section>

      {/* History */}
      <Section title="History">
        {log.length === 0 ? (
          <p className="text-sm text-slate-500">No activity yet.</p>
        ) : (
          <ol className="space-y-3">
            {log.map((entry, index) => (
              <li key={index} className="border-l-2 border-[#FFC72C] pl-4">
                <p className="text-sm text-slate-800">
                  {entry.event === "Submitted"
                    ? `Submitted by ${entry.by ?? "-"}`
                    : `${entry.decision ?? "Updated"} at ${entry.stage ?? "-"} by ${entry.by ?? "-"}`}
                </p>
                <p className="text-xs text-slate-500">
                  {formatDateTime(entry.at)}
                </p>
                {entry.remarks && (
                  <p className="mt-1 text-sm text-slate-600">
                    Reason: {entry.remarks}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  );
}

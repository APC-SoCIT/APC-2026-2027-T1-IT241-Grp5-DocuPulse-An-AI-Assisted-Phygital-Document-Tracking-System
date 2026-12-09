"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { supabase } from "../../../../../lib/supabase/client";

type Slip = {
  id: string;
  control_number: string | null;
  form_type: string;
  document_type: string | null;
  requested_by: string | null;
  department: string | null;
  date_filed: string | null;
  date_needed: string | null;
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

function statusLine(slip: Slip) {
  if (slip.overall_status === "Approved") return "Fully approved";
  if (slip.overall_status === "Rejected") return "Rejected";
  return `With ${slip.assigned_department ?? "the next office"}`;
}

function Row({
  label,
  value,
}: Readonly<{ label: string; value: string }>) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-200 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium text-slate-900">{value}</dd>
    </div>
  );
}

export default function PrintView({ id }: Readonly<{ id: string }>) {
  const [slip, setSlip] = useState<Slip | null>(null);
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("requisitions")
        .select(
          "id, control_number, form_type, document_type, requested_by, department, date_filed, date_needed, overall_status, assigned_department"
        )
        .eq("id", id)
        .maybeSingle();

      if (error || !data) {
        setErrorMessage(
          "This request could not be found, or you do not have access to it."
        );
        setLoading(false);
        return;
      }

      setSlip(data as Slip);
      setLink(`${window.location.origin}/dashboard/requisitions/${id}`);
      setLoading(false);
    }

    void load();
  }, [id]);

  if (loading) {
    return <p className="p-8 text-sm text-slate-500">Loading...</p>;
  }

  if (errorMessage || !slip) {
    return (
      <p className="m-8 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {errorMessage}
      </p>
    );
  }

  return (
    <div className="p-8">
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md bg-[#003B7A] px-5 py-2 text-sm font-semibold text-white hover:brightness-125"
        >
          Print slip
        </button>
        <p className="text-sm text-slate-500">
          Attach the printed slip to the paper form. Scanning the code opens
          this request in DocuPulse after sign-in.
        </p>
      </div>

      <div className="mx-auto max-w-md rounded-md border-2 border-slate-800 bg-white p-6">
        <p className="text-center text-xs font-semibold uppercase tracking-widest text-slate-500">
          Asia Pacific College
        </p>
        <h1 className="mt-1 text-center text-xl font-bold text-[#003B7A]">
          DocuPulse tracking slip
        </h1>
        <div className="mx-auto mt-3 h-0.5 w-12 bg-[#FFC72C]" />

        <p className="mt-5 text-center text-3xl font-bold tracking-tight text-slate-900">
          {slip.control_number ?? "No control number"}
        </p>

        <div className="mt-5 flex justify-center">
          <div className="rounded-md border border-slate-300 bg-white p-3">
            <QRCodeSVG value={link} size={200} level="M" />
          </div>
        </div>
        <p className="mt-2 text-center text-xs text-slate-500">
          Scan to open this request
        </p>

        <dl className="mt-5">
          <Row
            label="Form"
            value={
              slip.document_type
                ? `${slip.form_type} (${slip.document_type})`
                : slip.form_type
            }
          />
          <Row label="Requested by" value={slip.requested_by ?? "-"} />
          <Row label="Department" value={slip.department ?? "-"} />
          <Row label="Date filed" value={formatDate(slip.date_filed)} />
          <Row label="Date needed" value={formatDate(slip.date_needed)} />
          <Row label="Status when printed" value={statusLine(slip)} />
        </dl>

        <p className="mt-4 text-center text-xs text-slate-400">
          The code holds only a link. Anyone who scans it must sign in.
        </p>
      </div>
    </div>
  );
}
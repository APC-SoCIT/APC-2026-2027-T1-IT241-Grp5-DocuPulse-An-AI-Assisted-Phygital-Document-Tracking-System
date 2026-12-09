"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../../../../../lib/supabase/client";
import DuplicateWarning, {
  type DuplicateMatch,
} from "../../../_components/DuplicateWarning";
import {
  ACCEPT,
  MAX_FILES,
  checkFile,
  formatSize,
  uploadAttachment,
} from "../../../_components/attachments";

import { LIMITS, friendlyError } from "../../../_components/limits";

type ItemRow = {
  key: number;
  name: string;
  purpose: string;
  qty: string;
  unit_cost: string;
};

type FieldErrors = Record<string, string>;

const STOCK = "Issue from stock";

const requestTypes = [
  { value: "Payment", label: "Payment" },
  { value: "Purchase", label: "Purchase" },
  { value: STOCK, label: "Issue from stock (available in office)" },
];

function emptyItem(key: number): ItemRow {
  return { key, name: "", purpose: "", qty: "1", unit_cost: "" };
}

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

function lineTotal(item: ItemRow) {
  return (Number(item.qty) || 0) * (Number(item.unit_cost) || 0);
}

// The total the way the database adds it up (each line rounded to centavos)
function roundedTotal(items: ItemRow[]) {
  const cents = items.reduce(
    (sum, item) => sum + Math.round(lineTotal(item) * 100),
    0
  );
  return cents / 100;
}

// Today's date in the user's own time zone, as YYYY-MM-DD
function todayLocal() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#003B7A] focus:outline-none";

// The same box, shown in red when it needs attention
const inputErrorClass =
  "w-full rounded-md border border-red-500 bg-red-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 ring-1 ring-red-500 focus:outline-none";

const labelClass = "mb-1 block text-sm font-medium text-slate-700";

// Which input id each item field uses
const itemFieldId: Record<"qty" | "name" | "unit_cost" | "purpose", string> = {
  qty: "qty",
  name: "name",
  unit_cost: "cost",
  purpose: "purpose",
};

function FieldError({ message }: Readonly<{ message?: string }>) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-600">{message}</p>;
}

export default function RequisitionFormPage() {
  const router = useRouter();
  const [department, setDepartment] = useState("");
  const [docType, setDocType] = useState("");
  const [dateNeeded, setDateNeeded] = useState("");
  const [chargeTo, setChargeTo] = useState("");
  const [remarks, setRemarks] = useState("");
  const [items, setItems] = useState<ItemRow[]>([emptyItem(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[] | null>(null);

  // Supporting documents
  const [pickedFiles, setPickedFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [uploadProblems, setUploadProblems] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Items taken from the office stock need no cost
  const isStock = docType === STOCK;

  // Show the requestor's department (the database uses the same one)
  useEffect(() => {
    async function loadDepartment() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) return;

      const { data: rows } = await supabase
        .from("user_roles")
        .select("department, created_at")
        .eq("user_id", userData.user.id)
        .not("department", "is", null)
        .order("created_at", { ascending: true })
        .limit(1);

      const dept = rows?.[0]?.department ?? "";
      setDepartment(dept);
      setChargeTo((current) => current || dept);
    }
    loadDepartment();
  }, []);

  // Remove the red from one field once the person starts fixing it
  function clearError(id: string) {
    setErrors((current) => {
      if (!current[id]) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function fieldClass(id: string) {
    return errors[id] ? inputErrorClass : inputClass;
  }

  function chooseType(type: string) {
    setDocType(type);
    setErrors((current) => {
      const next = { ...current };
      delete next.docType;
      // The cost boxes disappear for stock requests, so drop their errors too
      if (type === STOCK) {
        Object.keys(next).forEach((key) => {
          if (key.endsWith("-cost")) delete next[key];
        });
      }
      return next;
    });
  }

  function updateItem(
    key: number,
    field: Exclude<keyof ItemRow, "key">,
    value: string
  ) {
    clearError(`item-${key}-${itemFieldId[field]}`);
    setItems((current) =>
      current.map((item) =>
        item.key === key ? { ...item, [field]: value } : item
      )
    );
  }

  function addItem() {
    setItems((current) => [...current, emptyItem(nextKey)]);
    setNextKey(nextKey + 1);
  }

  function removeItem(key: number) {
    setItems((current) =>
      current.length === 1 ? current : current.filter((i) => i.key !== key)
    );
  }

  function handleFilesChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(e.target.files ?? []);
    e.target.value = ""; // lets the same file be chosen again
    if (chosen.length === 0) return;

    setFileError("");

    if (pickedFiles.length + chosen.length > MAX_FILES) {
      setFileError(
        `A request can have at most ${MAX_FILES} files. You can add ${Math.max(
          0,
          MAX_FILES - pickedFiles.length
        )} more.`
      );
      return;
    }

    for (const file of chosen) {
      const problem = checkFile(file);
      if (problem) {
        setFileError(problem);
        return;
      }
    }

    setPickedFiles((current) => [...current, ...chosen]);
  }

  function removePickedFile(index: number) {
    setFileError("");
    setPickedFiles((current) => current.filter((_, i) => i !== index));
  }

  const grandTotal = items.reduce((sum, item) => sum + lineTotal(item), 0);
  const errorCount = Object.keys(errors).length;

  // Sends the request to the database, then uploads the chosen files
  async function submitRequest() {
    setDuplicates(null);
    setErrorMessage("");
    setSubmitting(true);

    // The item name and purpose are joined into the single
    // "particulars / purpose" column of the ERD.
    const { data: newId, error } = await supabase.rpc(
      "submit_general_requisition",
      {
        p_charge_to: chargeTo.trim() || null,
        p_date_needed: dateNeeded,
        p_document_type: docType,
        p_remarks: remarks.trim() || null,
        p_items: items.map((item) => ({
          particulars: `${item.name.trim()} — ${item.purpose.trim()}`,
          qty: Number(item.qty),
          unit_cost: isStock ? 0 : Number(item.unit_cost),
        })),
      }
    );

    if (error) {
      setErrorMessage(friendlyError(error.message));
      setSubmitting(false);
      return;
    }

    // The request is saved. Now upload the files to it.
    if (pickedFiles.length > 0 && typeof newId === "string") {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      const problems: string[] = [];

      if (userId) {
        for (const file of pickedFiles) {
          const problem = await uploadAttachment(newId, userId, file);
          if (problem) problems.push(problem);
        }
      } else {
        problems.push("Your session expired before the files could be added.");
      }

      if (problems.length > 0) {
        // Stay here so nothing is submitted twice
        setCreatedId(newId);
        setUploadProblems(problems);
        setSubmitting(false);
        return;
      }
    }

    // Done, go back to the list
    router.push("/dashboard/requisitions");
  }

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage("");
    setDuplicates(null);

    // 1. Check every field and collect ALL the problems
    const found: FieldErrors = {};
    let firstId: string | null = null;

    function flag(id: string, message: string) {
      if (!found[id]) found[id] = message;
      if (!firstId) firstId = id;
    }

    if (!docType) {
      flag("docType", "Please choose what this request is for.");
    }

    if (!dateNeeded) {
      flag("dateNeeded", "Please choose the date needed.");
    } else if (dateNeeded < todayLocal()) {
      flag("dateNeeded", "The date needed cannot be in the past.");
    }

    items.forEach((item) => {
      const qty = Number(item.qty);
      const cost = Number(item.unit_cost);

      if (
        item.qty.trim() === "" ||
        !Number.isInteger(qty) ||
        qty < 1 ||
        qty > LIMITS.quantity
      ) {
        flag(
          `item-${item.key}-qty`,
          `Enter a whole number from 1 to ${LIMITS.quantity.toLocaleString("en-PH")}.`
        );
      }
      if (!item.name.trim()) {
        flag(`item-${item.key}-name`, "Please enter the item name.");
      }
      if (!isStock) {
        if (item.unit_cost.trim() === "" || Number.isNaN(cost) || cost < 0) {
          flag(`item-${item.key}-cost`, "Please enter the unit cost.");
        } else if (cost > LIMITS.unitCost) {
          flag(
            `item-${item.key}-cost`,
            `The unit cost cannot be more than ₱${LIMITS.unitCost.toLocaleString("en-PH")}.`
          );
        } else if (qty * cost > LIMITS.lineTotal) {
          flag(
            `item-${item.key}-cost`,
            `A single line cannot total more than ₱${LIMITS.lineTotal.toLocaleString("en-PH")}.`
          );
        }
      }
      if (!item.purpose.trim()) {
        flag(`item-${item.key}-purpose`, "Please enter the purpose.");
      }
    });

    setErrors(found);

    if (firstId) {
      const el = document.getElementById(firstId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        if (el instanceof HTMLInputElement) {
          el.focus({ preventScroll: true });
        }
      }
      return;
    }

    // 2. Ask whether a similar request was filed recently (requests with a
    //    cost only). If this check fails, the request is submitted normally.
    if (!isStock) {
      setSubmitting(true);
      const { data } = await supabase.rpc("check_duplicate_submission", {
        p_form_type: "Requisition Form",
        p_total: roundedTotal(items),
      });
      const matches = Array.isArray(data) ? (data as DuplicateMatch[]) : [];

      if (matches.length > 0) {
        setDuplicates(matches);
        setSubmitting(false);
        return;
      }
    }

    // 3. No match, submit
    await submitRequest();
  }

  return (
    <section className="p-8">
      {/* Page heading */}
      <div className="mb-8">
        <Link
          href="/dashboard/requisitions/new"
          className="text-sm text-slate-500 hover:text-[#003B7A] hover:underline"
        >
          ← Back to request types
        </Link>
        <h1 className="mt-3 font-serif text-3xl text-[#003B7A]">
          Requisition Form
        </h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          The control number, filing date, and your name are added
          automatically.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="max-w-4xl space-y-8 rounded-md border border-slate-300 bg-white p-6"
      >
        {/* Request details */}
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <p className={labelClass}>Request for</p>
            <div
              id="docType"
              className={`flex flex-wrap gap-x-6 gap-y-2 rounded-md ${
                errors.docType
                  ? "border border-red-500 bg-red-50 px-3 py-2 ring-1 ring-red-500"
                  : "pt-1"
              }`}
            >
              {requestTypes.map((type) => (
                <label
                  key={type.value}
                  className="flex items-center gap-2 text-sm text-slate-700"
                >
                  <input
                    type="radio"
                    name="docType"
                    value={type.value}
                    checked={docType === type.value}
                    onChange={() => chooseType(type.value)}
                  />
                  {type.label}
                </label>
              ))}
            </div>
            <FieldError message={errors.docType} />
            {isStock && (
              <p className="mt-2 text-xs text-slate-600">
                For items the office already has, such as bond paper or pens.
                No cost is needed. It goes to your Department Head, then to
                Logistics, who confirms the items are in stock.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="dateNeeded" className={labelClass}>
              Date needed
            </label>
            <input
              id="dateNeeded"
              type="date"
              ref={(el) => {
                if (el) el.min = todayLocal();
              }}
              value={dateNeeded}
              onChange={(e) => {
                clearError("dateNeeded");
                setDateNeeded(e.target.value);
              }}
              className={fieldClass("dateNeeded")}
            />
            <FieldError message={errors.dateNeeded} />
          </div>

          <div>
            <label htmlFor="department" className={labelClass}>
              Your department
            </label>
            <input
              id="department"
              type="text"
              value={department}
              readOnly
              className={`${inputClass} bg-slate-50 text-slate-600`}
            />
          </div>

            <div>
            <label htmlFor="chargeTo" className={labelClass}>
              Charge to (which department or unit pays for this?)
            </label>
            <input
              id="chargeTo"
              maxLength={100}
              type="text"
              value={chargeTo}
              onChange={(e) => setChargeTo(e.target.value)}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-slate-500">
              The department or unit whose funds will cover this request. It
              starts as your own department.
            </p>
          </div>
        </div>

        {/* Items */}
        <div>
          <h2 className="text-sm font-semibold text-slate-800">Items</h2>

          <div className="mt-3 space-y-4">
            {items.map((item, index) => (
              <div
                key={item.key}
                className="rounded-md border border-slate-300 bg-slate-50 p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-700">
                    Item {index + 1}
                  </p>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      className="text-sm text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-12">
                  <div className="md:col-span-2">
                    <label
                      htmlFor={`item-${item.key}-qty`}
                      className="mb-1 block text-xs text-slate-500"
                    >
                      Qty
                    </label>
                    <input
                      id={`item-${item.key}-qty`}
                      type="number"
                      min={1}
                      step={1}
                      value={item.qty}
                      onChange={(e) =>
                        updateItem(item.key, "qty", e.target.value)
                      }
                      className={fieldClass(`item-${item.key}-qty`)}
                    />
                    <FieldError message={errors[`item-${item.key}-qty`]} />
                  </div>

                  <div className={isStock ? "md:col-span-10" : "md:col-span-7"}>
                    <label
                      htmlFor={`item-${item.key}-name`}
                      className="mb-1 block text-xs text-slate-500"
                    >
                      Item name
                    </label>
                    <input
                      id={`item-${item.key}-name`}
                      type="text"
                      maxLength={150}
                      value={item.name}
                      onChange={(e) =>
                        updateItem(item.key, "name", e.target.value)
                      }
                      placeholder={
                        isStock ? "e.g. Bond paper (short)" : "e.g. Flash drive 64GB"
                      }
                      className={fieldClass(`item-${item.key}-name`)}
                    />
                    <FieldError message={errors[`item-${item.key}-name`]} />
                  </div>

                  {!isStock && (
                    <div className="md:col-span-3">
                      <label
                        htmlFor={`item-${item.key}-cost`}
                        className="mb-1 block text-xs text-slate-500"
                      >
                        Unit cost (PHP)
                      </label>
                      <input
                        id={`item-${item.key}-cost`}
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.unit_cost}
                        onChange={(e) =>
                          updateItem(item.key, "unit_cost", e.target.value)
                        }
                        className={fieldClass(`item-${item.key}-cost`)}
                      />
                      <FieldError message={errors[`item-${item.key}-cost`]} />
                    </div>
                  )}

                  <div className="md:col-span-12">
                    <label
                      htmlFor={`item-${item.key}-purpose`}
                      className="mb-1 block text-xs text-slate-500"
                    >
                      Purpose
                    </label>
                    <input
                      id={`item-${item.key}-purpose`}
                      type="text"
                      maxLength={300}
                      value={item.purpose}
                      onChange={(e) =>
                        updateItem(item.key, "purpose", e.target.value)
                      }
                      placeholder="Why is this item needed?"
                      className={fieldClass(`item-${item.key}-purpose`)}
                    />
                    <FieldError message={errors[`item-${item.key}-purpose`]} />
                  </div>
                </div>

                {!isStock && (
                  <p className="mt-3 text-right text-sm text-slate-600">
                    Total cost:{" "}
                    <span className="font-semibold text-slate-800">
                      {peso.format(lineTotal(item))}
                    </span>
                  </p>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addItem}
            className="mt-4 rounded-md border border-[#003B7A] px-4 py-2 text-sm font-semibold text-[#003B7A] transition hover:bg-[#003B7A] hover:text-white"
          >
            + Add another item
          </button>
        </div>

        {/* Total (not shown for stock requests) */}
        {!isStock && (
          <div className="flex justify-end border-t border-slate-200 pt-4">
            <p className="text-sm text-slate-600">
              Total:{" "}
              <span className="text-xl font-semibold text-[#003B7A]">
                {peso.format(grandTotal)}
              </span>
            </p>
          </div>
        )}

        {/* Remarks */}
        <div>
          <label htmlFor="remarks" className={labelClass}>
            Remarks (optional)
          </label>
          <textarea
            id="remarks"
            rows={3}
            maxLength={LIMITS.longText}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            className={inputClass}
          />
        </div>

        {/* Supporting documents */}
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            Supporting documents (optional)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            For example a quotation or a proposal. Up to {MAX_FILES} files, 5 MB
            each. PDF, PNG, JPG, Word (.docx), or Excel (.xlsx).
          </p>

          {pickedFiles.length > 0 && (
            <ul className="mt-3 divide-y divide-slate-200 rounded-md border border-slate-300">
              {pickedFiles.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${index}`}
                  className="flex items-center justify-between gap-3 px-4 py-2"
                >
                  <span
                    className="min-w-0 truncate text-sm text-slate-800"
                    title={file.name}
                  >
                    {file.name}
                  </span>
                  <span className="flex shrink-0 items-center gap-4">
                    <span className="text-xs text-slate-500">
                      {formatSize(file.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removePickedFile(index)}
                      disabled={submitting || createdId !== null}
                      className="text-sm text-red-600 hover:underline disabled:opacity-60"
                    >
                      Remove
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={ACCEPT}
            onChange={handleFilesChosen}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={
              submitting || createdId !== null || pickedFiles.length >= MAX_FILES
            }
            className="mt-3 rounded-md border border-[#003B7A] px-4 py-2 text-sm font-semibold text-[#003B7A] transition hover:bg-[#003B7A] hover:text-white disabled:opacity-60"
          >
            + Add files
          </button>

          <FieldError message={fileError} />
        </div>

        {errorCount > 0 && (
          <p className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorCount === 1
              ? "Please fix the field highlighted in red."
              : `Please fix the ${errorCount} fields highlighted in red.`}
          </p>
        )}

        {errorMessage && (
          <p className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorMessage}
          </p>
        )}

        {duplicates && (
          <DuplicateWarning
            matches={duplicates}
            submitting={submitting}
            onConfirm={submitRequest}
            onCancel={() => setDuplicates(null)}
          />
        )}

        {createdId && (
          <div
            role="alert"
            className="rounded-md border border-amber-300 bg-amber-50 p-4"
          >
            <p className="text-sm font-semibold text-amber-900">
              Your request was submitted, but some files could not be added
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-900">
              {uploadProblems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-amber-900">
              You can add the files again from the request page while it is
              still pending.
            </p>
            <Link
              href={`/dashboard/requisitions/${createdId}`}
              className="mt-3 inline-block rounded-md bg-[#003B7A] px-4 py-2 text-sm font-semibold text-white hover:brightness-125"
            >
              Open the request
            </Link>
          </div>
        )}

        <div className="flex items-center gap-4">
          <button
            type="submit"
            disabled={submitting || duplicates !== null || createdId !== null}
            className="rounded-md bg-[#003B7A] px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-125 disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit request"}
          </button>
          <Link
            href="/dashboard/requisitions/new"
            className="text-sm text-slate-500 hover:underline"
          >
            Cancel
          </Link>
        </div>
      </form>
    </section>
  );
}
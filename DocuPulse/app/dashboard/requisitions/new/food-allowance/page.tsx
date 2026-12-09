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

type FieldErrors = Record<string, string>;

// Today's date in the user's own time zone, as YYYY-MM-DD.
// Only call this inside event handlers or ref callbacks, never while rendering.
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

function Check({
  label,
  checked,
  onChange,
}: Readonly<{
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}>) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function FieldError({ message }: Readonly<{ message?: string }>) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-600">{message}</p>;
}

export default function FoodAllowancePage() {
  const router = useRouter();
  const [department, setDepartment] = useState("");
  const [chargeTo, setChargeTo] = useState("");
  const [dateNeeded, setDateNeeded] = useState("");

  const [breakfast, setBreakfast] = useState(false);
  const [lunch, setLunch] = useState(false);
  const [dinner, setDinner] = useState(false);
  const [snack, setSnack] = useState(false);
  const [coffee, setCoffee] = useState(false);
  const [water, setWater] = useState(false);
  const [otherBeverage, setOtherBeverage] = useState("");

  const [venue, setVenue] = useState("");
  const [timeFrom, setTimeFrom] = useState("");
  const [timeTo, setTimeTo] = useState("");
  const [servingTime, setServingTime] = useState("");
  const [internalCount, setInternalCount] = useState("0");
  const [externalCount, setExternalCount] = useState("0");
  const [purpose, setPurpose] = useState("");
  const [special, setSpecial] = useState("");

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

  // Remove the red from fields once the person starts fixing them
  function clearError(...ids: string[]) {
    setErrors((current) => {
      if (!ids.some((id) => current[id])) return current;
      const next = { ...current };
      ids.forEach((id) => delete next[id]);
      return next;
    });
  }

  function fieldClass(id: string) {
    return errors[id] ? inputErrorClass : inputClass;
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

  const totalParticipants =
    (Number(internalCount) || 0) + (Number(externalCount) || 0);
  const errorCount = Object.keys(errors).length;

  // Sends the request to the database, then uploads the chosen files
  async function submitRequest() {
    setDuplicates(null);
    setErrorMessage("");
    setSubmitting(true);

    const { data: newId, error } = await supabase.rpc("submit_food_allowance", {
      p_charge_to: chargeTo.trim() || null,
      p_date_needed: dateNeeded,
      p_special_instructions: special.trim() || null,
      p_has_breakfast: breakfast,
      p_has_lunch: lunch,
      p_has_dinner: dinner,
      p_has_snack: snack,
      p_beverage_coffee: coffee,
      p_beverage_water: water,
      p_beverage_other: otherBeverage.trim() || null,
      p_venue: venue.trim(),
      p_time_from: timeFrom,
      p_time_to: timeTo,
      p_serving_time: servingTime || null,
      p_internal: Number(internalCount),
      p_external: Number(externalCount),
      p_purpose: purpose.trim(),
    });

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

    // 1. Check every field and collect ALL the problems.
    //    The calls are in the order the fields appear on the page.
    const found: FieldErrors = {};
    const order: string[] = [];

    function flag(id: string, message: string) {
      if (!found[id]) {
        found[id] = message;
        order.push(id);
      }
    }

    if (!dateNeeded) {
      flag("dateNeeded", "Please choose the date needed.");
    } else if (dateNeeded < todayLocal()) {
      flag("dateNeeded", "The date needed cannot be in the past.");
    }

    if (!venue.trim()) {
      flag("venue", "Please enter the venue.");
    }

    if (
      !(
        breakfast ||
        lunch ||
        dinner ||
        snack ||
        coffee ||
        water ||
        otherBeverage.trim()
      )
    ) {
      flag("needs", "Please choose at least one meal, snack, or beverage.");
    }

    if (!timeFrom) {
      flag("timeFrom", "Please enter the start time.");
    }
    if (!timeTo) {
      flag("timeTo", "Please enter the end time.");
    } else if (timeFrom && timeTo <= timeFrom) {
      flag("timeTo", "The end time must be after the start time.");
    }

    const internalNumber = Number(internalCount);
    const externalNumber = Number(externalCount);
    const internalOk =
      internalCount.trim() !== "" &&
      Number.isInteger(internalNumber) &&
      internalNumber >= 0 &&
      internalNumber <= LIMITS.participants;
    const externalOk =
      externalCount.trim() !== "" &&
      Number.isInteger(externalNumber) &&
      externalNumber >= 0 &&
      externalNumber <= LIMITS.participants;

    if (!internalOk) {
      flag("internalCount", "Enter a whole number from 0 to 10,000.");
    }
    if (!externalOk) {
      flag("externalCount", "Enter a whole number from 0 to 10,000.");
    }
    if (internalOk && externalOk && internalNumber + externalNumber < 1) {
      flag("internalCount", "Please enter at least one participant.");
    }

    if (!purpose.trim()) {
      flag("purpose", "Please enter the purpose.");
    }

    setErrors(found);

    if (order.length > 0) {
      const el = document.getElementById(order[0]);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLSelectElement ||
          el instanceof HTMLTextAreaElement
        ) {
          el.focus({ preventScroll: true });
        }
      }
      return;
    }

    // 2. Ask whether a similar request was filed recently.
    //    If this check fails for any reason, the request is submitted normally.
    setSubmitting(true);
    const { data } = await supabase.rpc("check_duplicate_submission", {
      p_form_type: "Food Allowance Request",
      p_date_needed: dateNeeded,
      p_venue: venue.trim(),
    });
    const matches = Array.isArray(data) ? (data as DuplicateMatch[]) : [];

    if (matches.length > 0) {
      setDuplicates(matches);
      setSubmitting(false);
      return;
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
          Food Allowance Request
        </h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          The control number, filing date, and your name are added
          automatically. The approved budget is filled in later by Logistics.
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
            <label htmlFor="venue" className={labelClass}>
              Venue
            </label>
            <input
              id="venue"
              type="text"
              maxLength={255}
              value={venue}
              onChange={(e) => {
                clearError("venue");
                setVenue(e.target.value);
              }}
              className={fieldClass("venue")}
            />
            <FieldError message={errors.venue} />
          </div>
        </div>

        {/* Meals, snacks, beverages */}
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            What is needed
          </h2>
          <div
            id="needs"
            className={`mt-3 grid gap-6 rounded-md md:grid-cols-3 ${
              errors.needs
                ? "border border-red-500 bg-red-50 p-3 ring-1 ring-red-500"
                : ""
            }`}
          >
            <div>
              <p className={labelClass}>Meals</p>
              <div className="space-y-2 pt-1">
                <Check
                  label="Breakfast"
                  checked={breakfast}
                  onChange={(v) => {
                    clearError("needs");
                    setBreakfast(v);
                  }}
                />
                <Check
                  label="Lunch"
                  checked={lunch}
                  onChange={(v) => {
                    clearError("needs");
                    setLunch(v);
                  }}
                />
                <Check
                  label="Dinner"
                  checked={dinner}
                  onChange={(v) => {
                    clearError("needs");
                    setDinner(v);
                  }}
                />
              </div>
            </div>

            <div>
              <p className={labelClass}>Snacks</p>
              <div className="space-y-2 pt-1">
                <Check
                  label="Snacks (AM / PM)"
                  checked={snack}
                  onChange={(v) => {
                    clearError("needs");
                    setSnack(v);
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Say which snack time in the special instructions.
              </p>
            </div>

            <div>
              <p className={labelClass}>Beverage</p>
              <div className="space-y-2 pt-1">
                <Check
                  label="Coffee"
                  checked={coffee}
                  onChange={(v) => {
                    clearError("needs");
                    setCoffee(v);
                  }}
                />
                <Check
                  label="Water"
                  checked={water}
                  onChange={(v) => {
                    clearError("needs");
                    setWater(v);
                  }}
                />
              </div>
              <input
                type="text"
                maxLength={255}
                value={otherBeverage}
                onChange={(e) => {
                  clearError("needs");
                  setOtherBeverage(e.target.value);
                }}
                placeholder="Other beverage (optional)"
                className={`${inputClass} mt-3`}
              />
            </div>
          </div>
          <FieldError message={errors.needs} />
        </div>

        {/* Time and participants */}
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            Time and participants
          </h2>
          <div className="mt-3 grid gap-5 md:grid-cols-3">
            <div>
              <label htmlFor="timeFrom" className={labelClass}>
                Time (from)
              </label>
              <input
                id="timeFrom"
                type="time"
                value={timeFrom}
                onChange={(e) => {
                  clearError("timeFrom", "timeTo");
                  setTimeFrom(e.target.value);
                }}
                className={fieldClass("timeFrom")}
              />
              <FieldError message={errors.timeFrom} />
              <p className="mt-1 text-xs text-slate-500">
                When the event starts, e.g. 12:00 PM
              </p>
            </div>

            <div>
              <label htmlFor="timeTo" className={labelClass}>
                Time (to)
              </label>
              <input
                id="timeTo"
                type="time"
                value={timeTo}
                onChange={(e) => {
                  clearError("timeTo");
                  setTimeTo(e.target.value);
                }}
                className={fieldClass("timeTo")}
              />
              <FieldError message={errors.timeTo} />
              <p className="mt-1 text-xs text-slate-500">
                When the event ends, e.g. 2:00 PM
              </p>
            </div>

            <div>
              <label htmlFor="servingTime" className={labelClass}>
                Serving time (optional)
              </label>
              <input
                id="servingTime"
                type="time"
                value={servingTime}
                onChange={(e) => setServingTime(e.target.value)}
                className={inputClass}
              />
              <p className="mt-1 text-xs text-slate-500">
                When the food should be served, e.g. 12:30 PM
              </p>
            </div>

            <div>
              <label htmlFor="internalCount" className={labelClass}>
                Internal participants
              </label>
              <input
                id="internalCount"
                type="number"
                min={0}
                step={1}
                value={internalCount}
                onChange={(e) => {
                  clearError("internalCount", "externalCount");
                  setInternalCount(e.target.value);
                }}
                className={fieldClass("internalCount")}
              />
              <FieldError message={errors.internalCount} />
              <p className="mt-1 text-xs text-slate-500">
                Students, faculty, and staff of APC
              </p>
            </div>

            <div>
              <label htmlFor="externalCount" className={labelClass}>
                External participants
              </label>
              <input
                id="externalCount"
                type="number"
                min={0}
                step={1}
                value={externalCount}
                onChange={(e) => {
                  clearError("internalCount", "externalCount");
                  setExternalCount(e.target.value);
                }}
                className={fieldClass("externalCount")}
              />
              <FieldError message={errors.externalCount} />
              <p className="mt-1 text-xs text-slate-500">
                Guests and speakers from outside
              </p>
            </div>

            <div className="flex items-end">
              <p className="text-sm text-slate-600">
                Total participants:{" "}
                <span className="font-semibold text-slate-800">
                  {totalParticipants}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Purpose and instructions */}
        <div className="grid gap-5">
          <div>
            <label htmlFor="purpose" className={labelClass}>
              Purpose (specification)
            </label>
            <textarea
              id="purpose"
              maxLength={LIMITS.longText}
              rows={3}
              value={purpose}
              onChange={(e) => {
                clearError("purpose");
                setPurpose(e.target.value);
              }}
              placeholder="What is the event, and why is a food allowance needed?"
              className={fieldClass("purpose")}
            />
            <FieldError message={errors.purpose} />
          </div>

          <div>
            <label htmlFor="special" className={labelClass}>
              Special instructions (optional)
            </label>
            <textarea
              id="special"
              maxLength={LIMITS.longText}
              rows={2}
              value={special}
              onChange={(e) => setSpecial(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>

        {/* Supporting documents */}
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            Supporting documents (optional)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            For example an event proposal or a program. Up to {MAX_FILES} files,
            5 MB each. PDF, PNG, JPG, Word (.docx), or Excel (.xlsx).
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
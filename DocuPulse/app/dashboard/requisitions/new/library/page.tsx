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

type BookRow = {
  key: number;
  title: string;
  edition: string;
  author: string;
  year: string;
  subject: string;
  kind: string;
  on_hand: string;
  copies: string;
  unit_cost: string;
};

type FieldErrors = Record<string, string>;

function emptyBook(key: number): BookRow {
  return {
    key,
    title: "",
    edition: "",
    author: "",
    year: "",
    subject: "",
    kind: "",
    on_hand: "0",
    copies: "1",
    unit_cost: "",
  };
}

const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

function lineTotal(book: BookRow) {
  return (Number(book.copies) || 0) * (Number(book.unit_cost) || 0);
}

// The total the way the database adds it up (each line rounded to centavos)
function roundedTotal(books: BookRow[]) {
  const cents = books.reduce(
    (sum, book) => sum + Math.round(lineTotal(book) * 100),
    0
  );
  return cents / 100;
}

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#003B7A] focus:outline-none";

// The same box, shown in red when it needs attention
const inputErrorClass =
  "w-full rounded-md border border-red-500 bg-red-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 ring-1 ring-red-500 focus:outline-none";

const labelClass = "mb-1 block text-sm font-medium text-slate-700";
const smallLabel = "mb-1 block text-xs text-slate-500";
const hintClass = "mt-1 text-xs text-slate-500";

function FieldError({ message }: Readonly<{ message?: string }>) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-600">{message}</p>;
}

export default function LibraryRequisitionPage() {
  const router = useRouter();
  const [department, setDepartment] = useState("");
  const [vendor, setVendor] = useState("");
  const [books, setBooks] = useState<BookRow[]>([emptyBook(1)]);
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

      setDepartment(rows?.[0]?.department ?? "");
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

  function updateBook(
    key: number,
    field: Exclude<keyof BookRow, "key">,
    value: string
  ) {
    clearError(`book-${key}-${field}`);
    setBooks((current) =>
      current.map((book) =>
        book.key === key ? { ...book, [field]: value } : book
      )
    );
  }

  function addBook() {
    setBooks((current) => [...current, emptyBook(nextKey)]);
    setNextKey(nextKey + 1);
  }

  function removeBook(key: number) {
    setBooks((current) =>
      current.length === 1 ? current : current.filter((b) => b.key !== key)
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

  const grandTotal = books.reduce((sum, book) => sum + lineTotal(book), 0);
  const errorCount = Object.keys(errors).length;

  // Sends the request to the database, then uploads the chosen files
  async function submitRequest() {
    setDuplicates(null);
    setErrorMessage("");
    setSubmitting(true);

    const { data: newId, error } = await supabase.rpc(
      "submit_library_requisition",
      {
        p_vendor: vendor.trim() || null,
        p_items: books.map((book) => ({
          title: book.title.trim(),
          edition: book.edition.trim(),
          author: book.author.trim(),
          year: Number(book.year),
          subject: book.subject.trim(),
          kind: book.kind,
          on_hand: Number(book.on_hand),
          copies: Number(book.copies),
          unit_cost: Number(book.unit_cost),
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

    // 1. Check every field of every book and collect ALL the problems.
    //    The calls are in the order the fields appear on the page.
    const found: FieldErrors = {};
    const order: string[] = [];
    const maxYear = new Date().getFullYear() + 1;

    function flag(id: string, message: string) {
      if (!found[id]) {
        found[id] = message;
        order.push(id);
      }
    }

    books.forEach((book) => {
      const id = (field: string) => `book-${book.key}-${field}`;
      const year = Number(book.year);
      const onHand = Number(book.on_hand);
      const copies = Number(book.copies);
      const cost = Number(book.unit_cost);

      if (!book.title.trim()) {
        flag(id("title"), "Please enter the title.");
      }
      if (!book.author.trim()) {
        flag(id("author"), "Please enter the author.");
      }
      if (
        book.year.trim() === "" ||
        !Number.isInteger(year) ||
        year < 1400 ||
        year > maxYear
      ) {
        flag(id("year"), "Enter a valid year, e.g. 2019.");
      }
      if (!book.subject.trim()) {
        flag(id("subject"), "Please enter the subject.");
      }
      if (!book.kind) {
        flag(id("kind"), "Choose Reference or Textbook.");
      }
      if (
        book.on_hand.trim() === "" ||
        !Number.isInteger(onHand) ||
        onHand < 0 ||
        onHand > LIMITS.onHand
      ) {
        flag(
          id("on_hand"),
          `Enter a whole number from 0 to ${LIMITS.onHand.toLocaleString("en-PH")}.`
        );
      }
      if (
        book.copies.trim() === "" ||
        !Number.isInteger(copies) ||
        copies < 1 ||
        copies > LIMITS.copies
      ) {
        flag(
          id("copies"),
          `Enter a whole number from 1 to ${LIMITS.copies.toLocaleString("en-PH")}.`
        );
      }
      if (book.unit_cost.trim() === "" || Number.isNaN(cost) || cost < 0) {
        flag(id("unit_cost"), "Please enter the unit cost.");
      } else if (cost > LIMITS.bookUnitCost) {
        flag(
          id("unit_cost"),
          `The unit cost cannot be more than ₱${LIMITS.bookUnitCost.toLocaleString("en-PH")}.`
        );
      } else if (copies * cost > LIMITS.lineTotal) {
        flag(
          id("unit_cost"),
          `A single book line cannot total more than ₱${LIMITS.lineTotal.toLocaleString("en-PH")}.`
        );
      }
    });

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
      p_form_type: "Library Requisition",
      p_total: roundedTotal(books),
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
          Library Purchase Requisition
        </h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          List every book you want the library to buy. The control number,
          filing date, and your name are added automatically.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="max-w-4xl space-y-8 rounded-md border border-slate-300 bg-white p-6"
      >
        {/* Request details */}
        <div className="max-w-md">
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

        {/* Books */}
        <div>
          <h2 className="text-sm font-semibold text-slate-800">Books</h2>

          <div className="mt-3 space-y-4">
            {books.map((book, index) => (
              <div
                key={book.key}
                className="rounded-md border border-slate-300 bg-slate-50 p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-700">
                    Book {index + 1}
                  </p>
                  {books.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeBook(book.key)}
                      className="text-sm text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-12">
                  <div className="md:col-span-8">
                    <label
                      htmlFor={`book-${book.key}-title`}
                      className={smallLabel}
                    >
                      Title
                    </label>
                    <input
                      id={`book-${book.key}-title`}
                      type="text"
                      maxLength={300}
                      value={book.title}
                      onChange={(e) =>
                        updateBook(book.key, "title", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-title`)}
                    />
                    <FieldError message={errors[`book-${book.key}-title`]} />
                    <p className={hintClass}>e.g. Database System Concepts</p>
                  </div>

                  <div className="md:col-span-4">
                    <label
                      htmlFor={`book-${book.key}-edition`}
                      className={smallLabel}
                    >
                      Edition (optional)
                    </label>
                    <input
                      id={`book-${book.key}-edition`}
                      type="text"
                      maxLength={60}
                      value={book.edition}
                      onChange={(e) =>
                        updateBook(book.key, "edition", e.target.value)
                      }
                      className={inputClass}
                    />
                    <p className={hintClass}>e.g. 7th edition</p>
                  </div>

                  <div className="md:col-span-8">
                    <label
                      htmlFor={`book-${book.key}-author`}
                      className={smallLabel}
                    >
                      Author
                    </label>
                    <input
                      id={`book-${book.key}-author`}
                      type="text"
                      maxLength={150}
                      value={book.author}
                      onChange={(e) =>
                        updateBook(book.key, "author", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-author`)}
                    />
                    <FieldError message={errors[`book-${book.key}-author`]} />
                    <p className={hintClass}>e.g. Abraham Silberschatz</p>
                  </div>

                  <div className="md:col-span-4">
                    <label
                      htmlFor={`book-${book.key}-year`}
                      className={smallLabel}
                    >
                      Published year
                    </label>
                    <input
                      id={`book-${book.key}-year`}
                      type="number"
                      min={1400}
                      step={1}
                      value={book.year}
                      onChange={(e) =>
                        updateBook(book.key, "year", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-year`)}
                    />
                    <FieldError message={errors[`book-${book.key}-year`]} />
                    <p className={hintClass}>e.g. 2019</p>
                  </div>

                  <div className="md:col-span-6">
                    <label
                      htmlFor={`book-${book.key}-subject`}
                      className={smallLabel}
                    >
                      Subject
                    </label>
                    <input
                      id={`book-${book.key}-subject`}
                      type="text"
                      maxLength={255}
                      value={book.subject}
                      onChange={(e) =>
                        updateBook(book.key, "subject", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-subject`)}
                    />
                    <FieldError message={errors[`book-${book.key}-subject`]} />
                    <p className={hintClass}>The course or topic it supports</p>
                  </div>

                  <div className="md:col-span-3">
                    <label
                      htmlFor={`book-${book.key}-kind`}
                      className={smallLabel}
                    >
                      Reference / Textbook
                    </label>
                    <select
                      id={`book-${book.key}-kind`}
                      value={book.kind}
                      onChange={(e) =>
                        updateBook(book.key, "kind", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-kind`)}
                    >
                      <option value="">Choose one</option>
                      <option value="Reference">Reference</option>
                      <option value="Textbook">Textbook</option>
                    </select>
                    <FieldError message={errors[`book-${book.key}-kind`]} />
                  </div>

                  <div className="md:col-span-3">
                    <label
                      htmlFor={`book-${book.key}-on_hand`}
                      className={smallLabel}
                    >
                      Library inventory
                    </label>
                    <input
                      id={`book-${book.key}-on_hand`}
                      type="number"
                      min={0}
                      step={1}
                      value={book.on_hand}
                      onChange={(e) =>
                        updateBook(book.key, "on_hand", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-on_hand`)}
                    />
                    <FieldError message={errors[`book-${book.key}-on_hand`]} />
                    <p className={hintClass}>Copies the library already has</p>
                  </div>

                  <div className="md:col-span-4">
                    <label
                      htmlFor={`book-${book.key}-copies`}
                      className={smallLabel}
                    >
                      Copies to be purchased
                    </label>
                    <input
                      id={`book-${book.key}-copies`}
                      type="number"
                      min={1}
                      step={1}
                      value={book.copies}
                      onChange={(e) =>
                        updateBook(book.key, "copies", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-copies`)}
                    />
                    <FieldError message={errors[`book-${book.key}-copies`]} />
                    <p className={hintClass}>How many copies to buy</p>
                  </div>

                  <div className="md:col-span-4">
                    <label
                      htmlFor={`book-${book.key}-unit_cost`}
                      className={smallLabel}
                    >
                      Unit cost (PHP)
                    </label>
                    <input
                      id={`book-${book.key}-unit_cost`}
                      type="number"
                      min={0}
                      step="0.01"
                      value={book.unit_cost}
                      onChange={(e) =>
                        updateBook(book.key, "unit_cost", e.target.value)
                      }
                      className={fieldClass(`book-${book.key}-unit_cost`)}
                    />
                    <FieldError
                      message={errors[`book-${book.key}-unit_cost`]}
                    />
                    <p className={hintClass}>Price of one copy</p>
                  </div>

                  <div className="flex items-end md:col-span-4">
                    <p className="text-sm text-slate-600">
                      Total cost:{" "}
                      <span className="font-semibold text-slate-800">
                        {peso.format(lineTotal(book))}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addBook}
            className="mt-4 rounded-md border border-[#003B7A] px-4 py-2 text-sm font-semibold text-[#003B7A] transition hover:bg-[#003B7A] hover:text-white"
          >
            + Add another book
          </button>
        </div>

        {/* Total */}
        <div className="flex justify-end border-t border-slate-200 pt-4">
          <p className="text-sm text-slate-600">
            Total:{" "}
            <span className="text-xl font-semibold text-[#003B7A]">
              {peso.format(grandTotal)}
            </span>
          </p>
        </div>

        {/* Vendor */}
        <div>
          <label htmlFor="vendor" className={labelClass}>
            Vendor / publisher information (optional)
          </label>
          <textarea
            id="vendor"
            maxLength={LIMITS.longText}
            rows={3}
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            placeholder="Where the books can be bought: name, phone, or email"
            className={inputClass}
          />
        </div>

        {/* Supporting documents */}
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            Supporting documents (optional)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            For example a price quotation or a book list. Up to {MAX_FILES}{" "}
            files, 5 MB each. PDF, PNG, JPG, Word (.docx), or Excel (.xlsx).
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
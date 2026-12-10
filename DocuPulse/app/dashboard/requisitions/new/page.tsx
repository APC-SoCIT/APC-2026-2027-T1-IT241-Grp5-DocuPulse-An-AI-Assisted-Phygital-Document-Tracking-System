"use client";

import Link from "next/link";
import { useState } from "react";

type RequestType = {
  title: string;
  summary: string;
  href: string;
  prepare: string[];
  note: string;
};

// Edit these if your activity diagram shows a different route
const routeSteps = [
  {
    title: "Submit",
    detail: "You complete the form and submit it.",
  },
  {
    title: "AI check",
    detail:
      "The system looks for missing details and duplicates, and recommends where to route the request. People make the decisions.",
  },
  {
    title: "Review for approval",
    detail:
      "Department Head, Academic Services, or Executive Director, depending on the routing.",
  },
  {
    title: "Budget review",
    detail: "Finance checks the budget impact.",
  },
  {
    title: "Processing",
    detail: "Logistics prepares and tracks the request.",
  },
];

const requestTypes: RequestType[] = [
  {
    title: "Requisition Form",
    summary: "Supplies, materials, or services.",
    href: "/dashboard/requisitions/new/general",
    prepare: [
      "Department and purpose of the request",
      "Each item: name, description, quantity, and unit",
      "Estimated unit cost per item",
      "Supporting documents, if you have any",
    ],
    note: "The total cost is computed from the items you list.",
  },
  {
    title: "Food Allowance Request",
    summary: "Meals for an event or activity.",
    href: "/dashboard/requisitions/new/food-allowance",
    prepare: [
      "Event name, date, and venue",
      "Number of internal and external participants",
      "Meal type",
      "Budget and justification",
    ],
    note: "Participant counts and budget are checked during budget review.",
  },
  {
    title: "Library Requisition",
    summary: "Books and references for the library.",
    href: "/dashboard/requisitions/new/library",
    prepare: [
      "Book title and author",
      "Publisher and edition",
      "ISBN",
      "Quantity and justification",
    ],
    note: "Library requests need more details than a standard requisition.",
  },
];

export default function CreateRequestPage() {
  const [selected, setSelected] = useState(0);
  const current = requestTypes[selected];

  return (
    <section className="p-8">
      {/* Page heading */}
      <div className="mb-8">
        <h1 className="font-serif text-3xl text-[#003B7A]">Create Request</h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          Choose a request type to see what you need and where it goes next.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-[280px_1fr]">
        {/* Left: request types */}
        <ul className="h-fit divide-y divide-slate-200 overflow-hidden rounded-md border border-slate-300 bg-slate-50">
          {requestTypes.map((type, index) => (
            <li key={type.title}>
              <button
                type="button"
                onClick={() => setSelected(index)}
                className={`block w-full border-l-4 px-4 py-4 text-left transition ${
                  index === selected
                    ? "border-[#FFC72C] bg-white"
                    : "border-transparent hover:bg-white/70"
                }`}
              >
                <span className="block text-sm font-semibold text-slate-800">
                  {type.title}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {type.summary}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {/* Right: details and route */}
        <div className="rounded-md border border-slate-300 bg-white p-6">
          <h2 className="text-2xl font-semibold text-[#003B7A]">
            {current.title}
          </h2>
          <p className="mt-1 text-sm text-slate-500">{current.note}</p>

          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                What to prepare
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                {current.prepare.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                Where your request goes
              </h3>
              <ol className="mt-3 space-y-4">
                {routeSteps.map((step, index) => (
                  <li key={step.title} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#003B7A] text-xs font-semibold text-white">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        {step.title}
                      </p>
                      <p className="text-xs text-slate-500">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs text-slate-500">
                High-cost or unusual requests may get extra review stages.
              </p>
            </div>
          </div>

          <div className="mt-8 border-t border-slate-200 pt-6">
            <Link
              href={current.href}
              className="inline-block rounded-md bg-[#003B7A] px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-125"
            >
              Start {current.title}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
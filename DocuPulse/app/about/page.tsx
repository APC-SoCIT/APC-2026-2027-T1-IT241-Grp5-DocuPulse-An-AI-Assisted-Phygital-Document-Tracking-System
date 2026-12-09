"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase/client";

const forms = [
  {
    name: "Requisition Form",
    text: "Items or services that must be paid for or bought, or items taken from the office stock.",
  },
  {
    name: "Food Allowance Request",
    text: "Meals, snacks, or beverages for an event. The approved cost per person is set by the Logistics Head.",
  },
  {
    name: "Library Purchase Requisition",
    text: "Books the library should buy, with the subject, copies, and cost of each.",
  },
];

const steps = [
  "You fill in a form. The control number, the date, and your name are added for you.",
  "The request goes to the first signatory. Each office sees only the requests waiting for it.",
  "Each signatory approves, or rejects with a reason. You are notified at every step.",
  "A printed tracking slip with a QR code can travel with the paper copy.",
  "When the last signatory approves, the request is complete.",
];

const helpers = [
  {
    name: "Duplicate Detection",
    text: "Warns you before you submit a request similar to one you filed in the last 14 days, and gives reviewers notes on possible duplicates, very short descriptions, items with no cost, unusual amounts, and short notice.",
  },
  {
    name: "Smart Tagging",
    text: "Suggests a category for each request from the words in its items.",
  },
  {
    name: "Smart Flow Rerouting",
    text: "Recommends an extra Executive Director review for large requests from the office stock. The Department Head decides.",
  },
  {
    name: "Predictive Analytics",
    text: "Shows spending by month and by who pays, a typical month, and the effect of requests still in review, for Finance, the Executive Director, and Logistics.",
  },
  {
    name: "Ask DocuPulse",
    text: "A built-in assistant that answers questions about the status of your requests and how the workflow works.",
  },
];

const roles = [
  "Requestor",
  "Department Head",
  "Executive Director",
  "Finance",
  "Logistics",
  "ITRO (manages accounts)",
];

function Card({
  title,
  children,
}: Readonly<{ title: string; children: React.ReactNode }>) {
  return (
    <section className="rounded-md border border-slate-300 bg-white p-6">
      <h2 className="font-serif text-2xl text-[#003B7A]">{title}</h2>
      <div className="mt-2 h-0.5 w-10 rounded-full bg-[#FFC72C]" />
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function AboutPage() {
  const [signedIn, setSignedIn] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    async function check() {
      const { data } = await supabase.auth.getUser();
      setSignedIn(Boolean(data.user));
    }
    void check();
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  return (
    <div className="min-h-screen bg-[#F1F5F9]">
      <header className="bg-[#050B1F] text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <Image
              src="/apc-logo.png"
              alt="Asia Pacific College seal"
              width={40}
              height={40}
              className="h-10 w-10 object-contain"
            />
            <span className="text-xl font-bold tracking-tight">DocuPulse</span>
          </div>
          <Link
            href={signedIn ? "/dashboard" : "/login"}
            className="rounded-md bg-[#FFC72C] px-4 py-2 text-sm font-semibold text-[#003B7A] hover:brightness-110"
          >
            {signedIn ? "Back to Dashboard" : "Sign in"}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <div>
          <h1 className="font-serif text-4xl text-[#003B7A]">
            About DocuPulse
          </h1>
          <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
          <p className="mt-4 text-slate-700">
            DocuPulse is the document workflow system of Asia Pacific College.
            It moves requests through approval, shows where each one stands, and
            keeps requestors informed, so nobody has to chase a paper form from
            office to office.
          </p>
        </div>

        <Card title="What it handles">
          <p className="text-sm text-slate-600">
            DocuPulse covers three request forms:
          </p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-3">
            {forms.map((form) => (
              <li
                key={form.name}
                className="rounded-md border border-slate-200 bg-slate-50 p-4"
              >
                <p className="text-sm font-semibold text-slate-900">
                  {form.name}
                </p>
                <p className="mt-1 text-sm text-slate-600">{form.text}</p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="How a request moves">
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-slate-600">
            Who signs depends on the form and on whether money is involved.
            When it is, the Department Head signs first, then the Executive
            Director and Finance, and Logistics gives the final approval. A
            request for items from the office stock goes to the Department Head
            and then to Logistics. Nobody reviews their own request.
          </p>
        </Card>

        <Card title="Automatic helpers">
          <p className="text-sm text-slate-600">
            These follow fixed rules and are not a language model. They only
            recommend. People always decide.
          </p>
          <ul className="mt-3 space-y-3">
            {helpers.map((helper) => (
              <li key={helper.name} className="text-sm">
                <span className="font-semibold text-slate-900">
                  {helper.name}.
                </span>{" "}
                <span className="text-slate-600">{helper.text}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Who can use it">
          <p className="text-sm text-slate-600">
            Accounts are created by the ITRO office. There is no
            self-registration, and what each person sees depends on their role:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {roles.map((role) => (
              <span
                key={role}
                className="rounded-md bg-slate-100 px-3 py-1 text-sm text-slate-700"
              >
                {role}
              </span>
            ))}
          </div>
          <p className="mt-4 text-sm text-slate-600">
            For an account or a password problem, contact the ITRO office.
          </p>
        </Card>

        <Card title="The team">
          <div className="flex items-center gap-4">
            <Image
              src="/team-logo.png"
              alt="Team PentaByte logo"
              width={56}
              height={56}
              className="h-14 w-14 shrink-0 object-contain"
            />
            <p className="text-sm text-slate-700">
              DocuPulse is a capstone project of Team PentaByte, Asia Pacific
              College, academic year 2026 to 2027. It is a prototype.
            </p>
          </div>
        </Card>
      </main>

      <footer className="pb-8 text-center text-xs text-slate-500">
        © 2026 Asia Pacific College. All rights reserved.
      </footer>
    </div>
  );
}
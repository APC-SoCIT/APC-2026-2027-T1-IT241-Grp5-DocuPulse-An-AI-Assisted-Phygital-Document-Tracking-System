"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase/client";
import { helpLines, suggestions, topics, type Topic } from "./knowledge";

type ChatLink = { label: string; href: string };
type Reply = { lines: string[]; links?: ChatLink[] };
type Message = Reply & { id: number; role: "user" | "assistant" };

type LogEntry = { decision?: string; remarks?: string | null };

type StatusRow = {
  id: string;
  control_number: string | null;
  form_type: string;
  document_type: string | null;
  department: string;
  requested_by: string | null;
  date_filed: string | null;
  overall_status: string;
  assigned_department: string | null;
  route_stages: string[] | null;
  verified_by: string | null;
  executive_director_by: string | null;
  funding_assured_by: string | null;
  approved_by: string | null;
  processing_log: LogEntry[] | null;
};

const CONTROL_NUMBER = /req-\d{4}-\d{4}/i;

// A message that starts by asking the assistant to DO something
const ACTION_REQUEST =
  /^(please |can you |could you |pls )?(approve|reject|delete|cancel|change|edit|remove|withdraw)\b/i;

const REVIEW_ROLES = [
  "Department Head",
  "Executive Director",
  "Finance",
  "Logistics",
];

const ROLE_PHRASES = [
  "my role",
  "my roles",
  "what role",
  "what roles",
  "who am i",
  "my department",
  "my position",
];

const QUEUE_PHRASES = [
  "waiting for my review",
  "to review",
  "my queue",
  "review queue",
  "pending approvals",
  "need my approval",
  "for my approval",
  "awaiting my",
  "waiting for me",
  "what do i need to approve",
  "my approvals",
];

const MY_REQUEST_PHRASES = [
  "my requests",
  "my pending",
  "my submissions",
  "my forms",
  "how many requests",
  "where is my request",
  "status of my request",
  "my request status",
  "track my request",
  "show my request",
  "list my request",
];

function normalize(text: string) {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9*\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ` ${cleaned} `;
}

// A keyword ending in * matches any word that starts with it
function hasKeyword(padded: string, keyword: string) {
  if (keyword.endsWith("*")) {
    return padded.includes(` ${keyword.slice(0, -1)}`);
  }
  return padded.includes(` ${keyword} `);
}

function hasAny(padded: string, keywords: string[]) {
  return keywords.some((keyword) => hasKeyword(padded, keyword));
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return date.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

const LOOKUP_FAILED: Reply = {
  lines: ["I couldn't look that up right now. Please try again."],
};

// "Where is REQ-2026-0001?"
async function statusAnswer(controlNumber: string): Promise<Reply> {
  const { data, error } = await supabase
    .from("requisitions")
    .select(
      "id, control_number, form_type, document_type, department, requested_by, date_filed, overall_status, assigned_department, route_stages, verified_by, executive_director_by, funding_assured_by, approved_by, processing_log"
    )
    .eq("control_number", controlNumber)
    .maybeSingle();

  if (error) return LOOKUP_FAILED;

  const row = data as unknown as StatusRow | null;
  if (!row) {
    return {
      lines: [
        `I couldn't find ${controlNumber} among the requests you can see. Check the number. Requests filed by other people are not visible to you unless they are with your office.`,
      ],
    };
  }

  const lines: string[] = [];
  const kind = row.document_type
    ? `${row.form_type} (${row.document_type})`
    : row.form_type;
  lines.push(
    `${row.control_number} is a ${kind} from ${row.department}, filed by ${
      row.requested_by ?? "an unknown requestor"
    } on ${formatDate(row.date_filed)}.`
  );

  if (row.overall_status === "Approved") {
    lines.push("It is fully approved.");
  } else if (row.overall_status === "Rejected") {
    lines.push("It was rejected, so the request is closed.");
    const rejection = [...(row.processing_log ?? [])]
      .reverse()
      .find((entry) => entry.decision === "Rejected");
    if (rejection?.remarks) {
      lines.push(`Reason given: ${rejection.remarks}`);
    }
  } else {
    lines.push(
      `It is waiting for the ${row.assigned_department ?? "next office"}.`
    );
    const route = row.route_stages;
    const index =
      route && row.assigned_department
        ? route.indexOf(row.assigned_department)
        : -1;
    if (route && index >= 0) {
      const after = route.slice(index + 1);
      lines.push(
        after.length > 0
          ? `After that it goes to: ${after.join(", then ")}.`
          : "That is the last step."
      );
    }
  }

  const signed = [
    row.verified_by && `Department Head: ${row.verified_by}`,
    row.executive_director_by && `Executive Director: ${row.executive_director_by}`,
    row.funding_assured_by && `Finance: ${row.funding_assured_by}`,
    row.approved_by && `Logistics: ${row.approved_by}`,
  ].filter(Boolean);
  lines.push(
    signed.length > 0
      ? `Signed so far: ${signed.join("; ")}.`
      : "Nobody has signed it yet."
  );

  return {
    lines,
    links: [
      { label: "Open the request", href: `/dashboard/requisitions/${row.id}` },
    ],
  };
}

// "Show my requests"
async function myRequestsAnswer(): Promise<Reply> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return { lines: ["Please sign in again."] };
  }

  const { data, error } = await supabase
    .from("requisitions")
    .select("id, control_number, form_type, overall_status, assigned_department")
    .eq("requestor_id", userData.user.id)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return LOOKUP_FAILED;

  const rows = (data ?? []) as {
    id: string;
    control_number: string | null;
    form_type: string;
    overall_status: string;
    assigned_department: string | null;
  }[];

  if (rows.length === 0) {
    return {
      lines: [
        "You haven't submitted any requests yet. Use Create Request in the menu to file one.",
      ],
      links: [{ label: "Create a request", href: "/dashboard/requisitions/new" }],
    };
  }

  const pending = rows.filter((r) => r.overall_status === "Pending");
  const approved = rows.filter((r) => r.overall_status === "Approved").length;
  const rejected = rows.filter((r) => r.overall_status === "Rejected").length;

  const lines = [
    `You have ${rows.length} request${rows.length === 1 ? "" : "s"}: ${pending.length} pending, ${approved} approved, ${rejected} rejected.`,
  ];
  pending.slice(0, 5).forEach((r) => {
    lines.push(
      `• ${r.control_number} (${r.form_type}) is with ${
        r.assigned_department ?? "the next office"
      }`
    );
  });
  if (pending.length > 5) {
    lines.push(`...and ${pending.length - 5} more pending.`);
  }

  return {
    lines,
    links: [{ label: "Open My Requests", href: "/dashboard/requisitions" }],
  };
}

// "What is waiting for my review?"
async function reviewQueueAnswer(): Promise<Reply> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return { lines: ["Please sign in again."] };
  }
  const uid = userData.user.id;

  const { data: roleRows } = await supabase
    .from("user_roles")
    .select("role_name")
    .eq("user_id", uid);
  const mine = (roleRows ?? [])
    .map((r) => r.role_name as string)
    .filter((role) => REVIEW_ROLES.includes(role));

  if (mine.length === 0) {
    return {
      lines: [
        "You don't have a review role, so nothing is waiting for you. Reviewers are the Department Head, the Executive Director, Finance, and Logistics.",
      ],
    };
  }

  const { data, error } = await supabase
    .from("requisitions")
    .select("id, control_number, form_type, requested_by, assigned_department")
    .eq("overall_status", "Pending")
    .neq("requestor_id", uid)
    .in("assigned_department", mine)
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) return LOOKUP_FAILED;

  const rows = (data ?? []) as {
    control_number: string | null;
    form_type: string;
    requested_by: string | null;
  }[];

  if (rows.length === 0) {
    return { lines: ["Nothing is waiting for your review right now."] };
  }

  const lines = [
    `${rows.length} request${rows.length === 1 ? " is" : "s are"} waiting for your review, oldest first:`,
  ];
  rows.slice(0, 5).forEach((r) => {
    lines.push(
      `• ${r.control_number} (${r.form_type}) from ${r.requested_by ?? "unknown"}`
    );
  });
  if (rows.length > 5) {
    lines.push(`...and ${rows.length - 5} more.`);
  }

  return {
    lines,
    links: [{ label: "Open Approvals", href: "/dashboard/approvals" }],
  };
}

// "What are my roles?"
async function myRolesAnswer(): Promise<Reply> {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return { lines: ["Please sign in again."] };
  }

  const { data, error } = await supabase
    .from("user_roles")
    .select("role_name, department")
    .eq("user_id", userData.user.id);

  if (error) return LOOKUP_FAILED;

  const rows = (data ?? []) as { role_name: string; department: string | null }[];
  if (rows.length === 0) {
    return { lines: ["Your account has no role. Please contact the ITRO office."] };
  }

  return {
    lines: [
      rows.length === 1 ? "Your role is:" : "Your roles are:",
      ...rows.map(
        (r) => `• ${r.role_name}${r.department ? ` (${r.department})` : ""}`
      ),
      "To change a role or department, contact the ITRO office.",
    ],
  };
}

async function answerFor(question: string): Promise<Reply> {
  // 1. A control number: look that request up
  const match = CONTROL_NUMBER.exec(question);
  if (match) {
    const status = await statusAnswer(match[0].toUpperCase());
    if (ACTION_REQUEST.test(question.trim())) {
      return {
        ...status,
        lines: [
          "I can't approve, reject, or change requests. I can only tell you where one stands.",
          ...status.lines,
        ],
      };
    }
    return status;
  }

  // 2. Questions about the person's own data
  const padded = normalize(question);
  if (hasAny(padded, ROLE_PHRASES)) return myRolesAnswer();
  if (hasAny(padded, QUEUE_PHRASES)) return reviewQueueAnswer();
  if (hasAny(padded, MY_REQUEST_PHRASES)) return myRequestsAnswer();

  // 3. The fixed topics: the best match wins, and the first listed wins a tie
  let best: Topic | null = null;
  let bestScore = 0;
  for (const topic of topics) {
    const weight = topic.weight ?? 1;
    const score =
      topic.keywords.filter((keyword) => hasKeyword(padded, keyword)).length *
      weight;
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }

  if (best) return { lines: best.answer, links: best.links };

  return { lines: ["I'm not sure how to answer that.", ...helpLines] };
}

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([
    { id: 1, role: "assistant", lines: helpLines },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(2);
  const listRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view (scrolls the chat box, not the page)
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;

    setInput("");
    setBusy(true);

    const userId = nextId.current++;
    setMessages((current) => [
      ...current,
      { id: userId, role: "user", lines: [text] },
    ]);

    let reply: Reply;
    try {
      reply = await answerFor(text);
    } catch {
      reply = {
        lines: ["Something went wrong while looking that up. Please try again."],
      };
    }

    const botId = nextId.current++;
    setMessages((current) => [
      ...current,
      { id: botId, role: "assistant", ...reply },
    ]);
    setBusy(false);
  }

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    void ask(input);
  }

  function clearChat() {
    setMessages([{ id: nextId.current++, role: "assistant", lines: helpLines }]);
  }

  return (
    <section className="p-4 sm:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl text-[#003B7A]">Ask DocuPulse</h1>
          <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
          <p className="mt-3 max-w-2xl text-sm text-slate-500">
            A built-in assistant. It answers from DocuPulse&apos;s own rules and
            from the requests you are allowed to see. It cannot approve, reject,
            or change anything.
          </p>
        </div>
        <button
          type="button"
          onClick={clearChat}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Clear chat
        </button>
      </div>

      <div className="flex max-w-3xl flex-col rounded-md border border-slate-300 bg-white">
        <div
          ref={listRef}
          aria-live="polite"
          className="h-[28rem] space-y-4 overflow-y-auto p-4"
        >
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[85%] space-y-2 rounded-md px-4 py-3 text-sm ${
                  message.role === "user"
                    ? "bg-[#003B7A] text-white"
                    : "bg-slate-100 text-slate-800"
                }`}
              >
                {message.lines.map((line, index) => (
                  <p key={`${message.id}-${index}`}>{line}</p>
                ))}
                {message.links && message.links.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {message.links.map((link) => (
                      <Link
                        key={link.href}
                        href={link.href}
                        className="rounded-md border border-[#003B7A] bg-white px-3 py-1.5 text-xs font-semibold text-[#003B7A] hover:bg-slate-50"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <p className="text-sm text-slate-500">Looking that up...</p>}
        </div>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => void ask(suggestion)}
                disabled={busy}
                className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {suggestion}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              type="text"
              maxLength={300}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              aria-label="Your question"
              placeholder="Ask a question, or type a control number like REQ-2026-0001"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#003B7A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || input.trim() === ""}
              className="shrink-0 rounded-md bg-[#003B7A] px-5 py-2 text-sm font-semibold text-white hover:brightness-125 disabled:opacity-60"
            >
              Send
            </button>
          </form>
        </div>
      </div>

      <p className="mt-4 max-w-3xl text-xs text-slate-500">
        This assistant follows fixed rules and is not a language model, so it
        only understands the topics it knows. Your messages are not saved.
      </p>
    </section>
  );
}
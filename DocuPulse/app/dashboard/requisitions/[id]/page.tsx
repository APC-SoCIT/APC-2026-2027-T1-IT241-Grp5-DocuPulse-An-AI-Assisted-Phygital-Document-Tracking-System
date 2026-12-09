import { Suspense } from "react";
import RequestSummary from "../../_components/RequestSummary";

async function SummaryLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RequestSummary id={id} showBack />;
}

export default function RequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <section className="p-8">
      <div className="max-w-4xl rounded-md border border-slate-300 bg-white p-6">
        <Suspense
          fallback={<p className="text-sm text-slate-500">Loading...</p>}
        >
          <SummaryLoader params={params} />
        </Suspense>
      </div>
    </section>
  );
}
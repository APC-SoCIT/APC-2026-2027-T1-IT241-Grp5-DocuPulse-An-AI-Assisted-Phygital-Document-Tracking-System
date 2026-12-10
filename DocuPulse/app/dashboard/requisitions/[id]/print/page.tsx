import { Suspense } from "react";
import PrintView from "./PrintView";

async function Content({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  const { id } = await params;
  return <PrintView id={id} />;
}

export default function PrintPage({
  params,
}: Readonly<{ params: Promise<{ id: string }> }>) {
  return (
    <Suspense
      fallback={<p className="p-8 text-sm text-slate-500">Loading...</p>}
    >
      <Content params={params} />
    </Suspense>
  );
}
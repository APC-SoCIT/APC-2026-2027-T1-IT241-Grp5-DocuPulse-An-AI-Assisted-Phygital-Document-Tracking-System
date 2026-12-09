import SpendingOutlook from "../_components/SpendingOutlook";

export default function SpendingPage() {
  return (
    <section className="p-4 sm:p-8">
      <div className="mb-8">
        <h1 className="font-serif text-3xl text-[#003B7A]">
          Spending Overview
        </h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          Approved spending, a typical month, and the money still waiting in
          review. These are automatic estimates that only recommend, and people
          decide. They show totals only. Individual requests are not listed
          here.
        </p>
      </div>

      <SpendingOutlook />
    </section>
  );
}
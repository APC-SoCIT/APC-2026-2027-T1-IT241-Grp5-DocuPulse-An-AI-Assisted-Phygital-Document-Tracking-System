import RoleGate from "../_components/RoleGate";

export default function BudgetLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <RoleGate allow={["Finance", "Executive Director", "Logistics"]}>
      {children}
    </RoleGate>
  );
}
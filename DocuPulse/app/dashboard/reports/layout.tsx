import RoleGate from "../_components/RoleGate";

export default function ReportsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <RoleGate allow={["Logistics"]}>{children}</RoleGate>;
}
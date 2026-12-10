import RoleGate from "../_components/RoleGate";

const REVIEWERS = [
  "Department Head",
  "Academic Services",
  "Executive Director",
  "Finance",
  "Logistics",
];

export default function ApprovalsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <RoleGate allow={REVIEWERS}>{children}</RoleGate>;
}
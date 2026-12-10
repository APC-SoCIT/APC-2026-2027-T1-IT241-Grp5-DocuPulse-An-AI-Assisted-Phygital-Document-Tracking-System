import RoleGate from "../_components/RoleGate";

export default function UsersLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <RoleGate allow={["ITRO"]}>{children}</RoleGate>;
}
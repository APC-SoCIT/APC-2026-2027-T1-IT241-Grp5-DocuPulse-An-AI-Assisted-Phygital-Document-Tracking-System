"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

const ROLE_OPTIONS = [
  "Requestor",
  "Department Head",
  "Finance",
  "Academic Services",
  "Executive Director",
  "Logistics",
  "ITRO",
];

const DEPARTMENT_SUGGESTIONS = [
  "Computer Studies",
  "Finance Office",
  "Logistics Office",
  "Library",
  "Academic Services",
  "Executive Director's Office",
  "ITRO",
];

type RoleRow = { roleName: string; department: string };

type ApiResult = { error?: string; email?: string };

type AccountRole = { role_name: string; department: string | null };

type Account = {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  contact_number: string | null;
  position_title: string | null;
  roles: AccountRole[];
};

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#003B7A] focus:outline-none";

const labelClass = "mb-1 block text-sm font-medium text-slate-700";

function makePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const values = new Uint32Array(12);
  crypto.getRandomValues(values);
  return Array.from(values, (v) => chars[v % chars.length]).join("");
}

// The role and department rows, used by both the create form and the edit panel
function RoleFields({
  rows,
  onChange,
  onAdd,
  onRemove,
}: Readonly<{
  rows: RoleRow[];
  onChange: (index: number, change: Partial<RoleRow>) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
}>) {
  return (
    <div>
      <p className="text-sm font-medium text-slate-700">Roles</p>
      <p className="mt-1 text-xs text-slate-500">
        A person can have more than one role. For a Department Head, the
        department must match their requestors&apos; department exactly (for
        example Computer Studies).
      </p>

      <div className="mt-3 space-y-3">
        {rows.map((row, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            <select
              value={row.roleName}
              onChange={(e) => onChange(index, { roleName: e.target.value })}
              className={`${inputClass} sm:w-56`}
              aria-label="Role"
            >
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              list="department-list"
              value={row.department}
              onChange={(e) => onChange(index, { department: e.target.value })}
              placeholder="Department"
              required
              className={`${inputClass} flex-1`}
              aria-label="Department"
            />
            {rows.length > 1 && (
              <button
                type="button"
                onClick={() => onRemove(index)}
                className="rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Remove
              </button>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onAdd}
        className="mt-3 text-sm font-medium text-[#003B7A] hover:underline"
      >
        + Add another role
      </button>
    </div>
  );
}

export default function UserManagementPage() {
  // Create form
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [positionTitle, setPositionTitle] = useState("");
  const [roles, setRoles] = useState<RoleRow[]>([
    { roleName: "Requestor", department: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Account list
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [disabledIds, setDisabledIds] = useState<Set<string>>(new Set());
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [listNotice, setListNotice] = useState("");
  const [search, setSearch] = useState("");

  // Edit panel
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFirst, setEditFirst] = useState("");
  const [editLast, setEditLast] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editContact, setEditContact] = useState("");
  const [editPosition, setEditPosition] = useState("");
  const [editRoles, setEditRoles] = useState<RoleRow[]>([]);
  const [editPassword, setEditPassword] = useState("");
  const [editDisabled, setEditDisabled] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const loadAccounts = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    setCurrentUserId(sessionData.session?.user.id ?? null);

    const [usersResult, rolesResult, statusResponse] = await Promise.all([
      supabase
        .from("users")
        .select(
          "id, email, first_name, last_name, contact_number, position_title"
        )
        .order("last_name", { ascending: true }),
      supabase.from("user_roles").select("user_id, role_name, department"),
      token
        ? fetch("/api/admin/users", {
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (usersResult.error || rolesResult.error) {
      setListError("Could not load the accounts. Please refresh the page.");
      setListLoading(false);
      return;
    }

    let disabled: string[] = [];
    let statusFailed = true;
    if (statusResponse?.ok) {
      const json = (await statusResponse.json()) as { disabledIds?: string[] };
      disabled = json.disabledIds ?? [];
      statusFailed = false;
    }

    const rolesByUser = new Map<string, AccountRole[]>();
    (rolesResult.data ?? []).forEach((r) => {
      const list = rolesByUser.get(r.user_id) ?? [];
      list.push({ role_name: r.role_name, department: r.department });
      rolesByUser.set(r.user_id, list);
    });

    setAccounts(
      (usersResult.data ?? []).map((u) => ({
        id: u.id,
        email: u.email,
        first_name: u.first_name,
        last_name: u.last_name,
        contact_number: u.contact_number,
        position_title: u.position_title,
        roles: rolesByUser.get(u.id) ?? [],
      }))
    );
    setDisabledIds(new Set(disabled));
    setListError(
      statusFailed
        ? "The accounts loaded, but the Active/Disabled status could not be read."
        : ""
    );
    setListLoading(false);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Scrolls the edit panel into view once, when it first appears
  const scrollToPanel = useCallback((el: HTMLDivElement | null) => {
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // ---------- Create form ----------
  function updateRole(index: number, change: Partial<RoleRow>) {
    setRoles((current) =>
      current.map((row, i) => (i === index ? { ...row, ...change } : row))
    );
  }

  function addRole() {
    setRoles((current) => [
      ...current,
      { roleName: "Requestor", department: "" },
    ]);
  }

  function removeRole(index: number) {
    setRoles((current) => current.filter((_, i) => i !== index));
  }

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setSaving(true);

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    if (!token) {
      setErrorMessage("Your session has expired. Please sign in again.");
      setSaving(false);
      return;
    }

    let result: ApiResult = {};
    let ok = false;

    try {
      const response = await fetch("/api/admin/create-user", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          email,
          password,
          firstName,
          lastName,
          contactNumber,
          positionTitle,
          roles,
        }),
      });
      ok = response.ok;
      result = (await response.json()) as ApiResult;
    } catch {
      setErrorMessage("Could not reach the server. Please try again.");
      setSaving(false);
      return;
    }

    if (!ok) {
      setErrorMessage(result.error ?? "Could not create the account.");
      setSaving(false);
      return;
    }

    setSuccessMessage(
      `Account created for ${result.email}. Temporary password: ${password}. Give it to the user and ask them to keep it private.`
    );
    setFirstName("");
    setLastName("");
    setEmail("");
    setPassword("");
    setContactNumber("");
    setPositionTitle("");
    setRoles([{ roleName: "Requestor", department: "" }]);
    setSaving(false);

    await loadAccounts();
  }

  // ---------- Edit panel ----------
  function openEdit(a: Account) {
    setEditingId(a.id);
    setEditFirst(a.first_name ?? "");
    setEditLast(a.last_name ?? "");
    setEditEmail(a.email);
    setEditContact(a.contact_number ?? "");
    setEditPosition(a.position_title ?? "");
    setEditRoles(
      a.roles.length > 0
        ? a.roles.map((r) => ({
            roleName: r.role_name,
            department: r.department ?? "",
          }))
        : [{ roleName: "Requestor", department: "" }]
    );
    setEditPassword("");
    setEditDisabled(disabledIds.has(a.id));
    setEditError("");
    setListNotice("");
  }

  function closeEdit() {
    setEditingId(null);
    setEditError("");
  }

  function updateEditRole(index: number, change: Partial<RoleRow>) {
    setEditRoles((current) =>
      current.map((row, i) => (i === index ? { ...row, ...change } : row))
    );
  }

  function addEditRole() {
    setEditRoles((current) => [
      ...current,
      { roleName: "Requestor", department: "" },
    ]);
  }

  function removeEditRole(index: number) {
    setEditRoles((current) => current.filter((_, i) => i !== index));
  }

  async function handleEditSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingId) return;

    setEditError("");
    setEditSaving(true);

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    if (!token) {
      setEditError("Your session has expired. Please sign in again.");
      setEditSaving(false);
      return;
    }

    let result: ApiResult = {};
    let ok = false;

    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id: editingId,
          firstName: editFirst,
          lastName: editLast,
          contactNumber: editContact,
          positionTitle: editPosition,
          roles: editRoles,
          newPassword: editPassword,
          disabled: editDisabled,
        }),
      });
      ok = response.ok;
      result = (await response.json()) as ApiResult;
    } catch {
      setEditError("Could not reach the server. Please try again.");
      setEditSaving(false);
      return;
    }

    if (!ok) {
      setEditError(result.error ?? "Could not save the changes.");
      setEditSaving(false);
      return;
    }

    const name = `${editFirst} ${editLast}`.trim();
    setListNotice(
      editPassword
        ? `Changes saved for ${name}. New temporary password: ${editPassword}. Give it to the user and ask them to keep it private.`
        : `Changes saved for ${name}.`
    );
    setEditPassword("");
    setEditSaving(false);
    setEditingId(null);

    await loadAccounts();
  }

  // ---------- List ----------
  const searchText = search.trim().toLowerCase();
  const visibleAccounts = accounts.filter((a) => {
    if (!searchText) return true;
    const haystack = [
      a.first_name ?? "",
      a.last_name ?? "",
      a.email,
      a.position_title ?? "",
      disabledIds.has(a.id) ? "disabled" : "active",
      ...a.roles.map((r) => `${r.role_name} ${r.department ?? ""}`),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(searchText);
  });

  const editingIsSelf = editingId !== null && editingId === currentUserId;

  return (
    <div className="p-8">
      <h1 className="font-serif text-3xl text-[#003B7A]">User Management</h1>
      <div className="mt-3 h-0.5 w-12 bg-[#FFC72C]" />
      <p className="mt-3 text-sm text-slate-500">
        Create, edit, and disable accounts. Users cannot register themselves.
      </p>

      <datalist id="department-list">
        {DEPARTMENT_SUGGESTIONS.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>

      {/* Create form */}
      <form
        onSubmit={handleSubmit}
        className="mt-6 max-w-3xl space-y-6 rounded-md border border-slate-200 bg-white p-6"
      >
        <h2 className="text-lg font-bold text-slate-800">Create an account</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="firstName" className={labelClass}>
              First name
            </label>
            <input
              id="firstName"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="lastName" className={labelClass}>
              Last name
            </label>
            <input
              id="lastName"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="email" className={labelClass}>
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="yourname@apc.edu.ph"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="password" className={labelClass}>
              Temporary password
            </label>
            <div className="flex gap-2">
              <input
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                required
                minLength={8}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => setPassword(makePassword())}
                className="shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Generate
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="contactNumber" className={labelClass}>
              Contact number (optional)
            </label>
            <input
              id="contactNumber"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="positionTitle" className={labelClass}>
              Position title (optional)
            </label>
            <input
              id="positionTitle"
              value={positionTitle}
              onChange={(e) => setPositionTitle(e.target.value)}
              placeholder="Example: Program Chair"
              className={inputClass}
            />
          </div>
        </div>

        <RoleFields
          rows={roles}
          onChange={updateRole}
          onAdd={addRole}
          onRemove={removeRole}
        />

        {errorMessage && (
          <p className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <p className="rounded-md border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800">
            {successMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-[#003B7A] px-5 py-2 text-sm font-semibold text-white hover:brightness-125 disabled:opacity-60"
        >
          {saving ? "Creating..." : "Create account"}
        </button>
      </form>

      {/* Existing accounts */}
      <div className="mt-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-800">
              Existing accounts
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {listLoading
                ? "Loading..."
                : `${visibleAccounts.length} of ${accounts.length} accounts`}
            </p>
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, role, department, status"
            aria-label="Search accounts"
            className={`${inputClass} sm:w-96`}
          />
        </div>

        {listError && (
          <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
            {listError}
          </p>
        )}
        {listNotice && (
          <p className="mt-3 rounded-md border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800">
            {listNotice}
          </p>
        )}

        {/* Edit panel */}
        {editingId && (
          <div
            ref={scrollToPanel}
            className="mt-4 max-w-3xl scroll-mt-6 rounded-md border border-[#003B7A] bg-white p-6"
          >
            <form onSubmit={handleEditSubmit} className="space-y-6">
              <div>
                <h3 className="text-lg font-bold text-slate-800">
                  Edit account
                </h3>
                <p className="mt-1 text-sm text-slate-500">{editEmail}</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="editFirst" className={labelClass}>
                    First name
                  </label>
                  <input
                    id="editFirst"
                    value={editFirst}
                    onChange={(e) => setEditFirst(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="editLast" className={labelClass}>
                    Last name
                  </label>
                  <input
                    id="editLast"
                    value={editLast}
                    onChange={(e) => setEditLast(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="editContact" className={labelClass}>
                    Contact number (optional)
                  </label>
                  <input
                    id="editContact"
                    value={editContact}
                    onChange={(e) => setEditContact(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="editPosition" className={labelClass}>
                    Position title (optional)
                  </label>
                  <input
                    id="editPosition"
                    value={editPosition}
                    onChange={(e) => setEditPosition(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <RoleFields
                rows={editRoles}
                onChange={updateEditRole}
                onAdd={addEditRole}
                onRemove={removeEditRole}
              />

              <div>
                <label htmlFor="editPassword" className={labelClass}>
                  Reset password (optional)
                </label>
                <div className="flex gap-2 sm:max-w-md">
                  <input
                    id="editPassword"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Leave empty to keep the current password"
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() => setEditPassword(makePassword())}
                    className="shrink-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Generate
                  </button>
                </div>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-700">
                  Account status:{" "}
                  <span
                    className={
                      editDisabled ? "text-red-700" : "text-green-700"
                    }
                  >
                    {editDisabled ? "Disabled" : "Active"}
                  </span>
                </p>
                {editingIsSelf ? (
                  <p className="mt-1 text-xs text-slate-500">
                    You cannot disable your own account.
                  </p>
                ) : (
                  <>
                    <p className="mt-1 text-xs text-slate-500">
                      A disabled person cannot sign in. Their past requests and
                      approvals stay in the system. The change is saved when you
                      click Save changes.
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditDisabled((v) => !v)}
                      className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {editDisabled ? "Enable account" : "Disable account"}
                    </button>
                  </>
                )}
              </div>

              {editError && (
                <p className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
                  {editError}
                </p>
              )}

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded-md bg-[#003B7A] px-5 py-2 text-sm font-semibold text-white hover:brightness-125 disabled:opacity-60"
                >
                  {editSaving ? "Saving..." : "Save changes"}
                </button>
                <button
                  type="button"
                  onClick={closeEdit}
                  disabled={editSaving}
                  className="rounded-md border border-slate-300 bg-white px-5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="mt-3 overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Position</th>
                <th className="px-4 py-3 font-semibold">Roles</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleAccounts.map((a) => {
                const isDisabled = disabledIds.has(a.id);
                return (
                  <tr
                    key={a.id}
                    className={`border-b border-slate-100 align-top ${
                      isDisabled ? "bg-slate-50 text-slate-400" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {`${a.first_name ?? ""} ${a.last_name ?? ""}`.trim() ||
                        "-"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{a.email}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.position_title || "-"}
                    </td>
                    <td className="px-4 py-3">
                      {a.roles.length === 0 ? (
                        <span className="text-slate-400">No role</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {a.roles.map((r, i) => (
                            <span
                              key={`${r.role_name}-${r.department}-${i}`}
                              className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700"
                            >
                              {r.role_name}
                              {r.department ? ` · ${r.department}` : ""}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-md px-2 py-1 text-xs font-medium ${
                          isDisabled
                            ? "bg-red-100 text-red-700"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {isDisabled ? "Disabled" : "Active"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
                        className="text-sm font-semibold text-[#003B7A] hover:underline"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!listLoading && visibleAccounts.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-6 text-center text-slate-500"
                  >
                    No accounts match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase/client";

type RoleRow = { role_name: string; department: string | null };

type Profile = {
  name: string;
  email: string;
  position: string | null;
  roles: RoleRow[];
};

const inputClass =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#003B7A] focus:outline-none";

const labelClass = "mb-1 block text-sm font-medium text-slate-700";

export default function AccountPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        setLoading(false);
        return;
      }

      const [userResult, roleResult] = await Promise.all([
        supabase
          .from("users")
          .select("first_name, last_name, email, position_title")
          .eq("id", userData.user.id)
          .single(),
        supabase
          .from("user_roles")
          .select("role_name, department")
          .eq("user_id", userData.user.id),
      ]);

      if (userResult.error || !userResult.data) {
        setLoadError("Could not load your account. Please refresh the page.");
        setLoading(false);
        return;
      }

      setProfile({
        name: `${userResult.data.first_name} ${userResult.data.last_name}`.trim(),
        email: userResult.data.email ?? userData.user.email ?? "",
        position: userResult.data.position_title,
        roles: (roleResult.data ?? []) as RoleRow[],
      });
      setLoading(false);
    }

    void load();
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!profile) return;

    if (!currentPassword) {
      setErrorMessage("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setErrorMessage("The new password must be at least 8 characters.");
      return;
    }
    if (newPassword === currentPassword) {
      setErrorMessage("The new password must be different from the current one.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("The new password and its confirmation do not match.");
      return;
    }

    setSaving(true);

    // 1. Make sure it is really the account owner: check the current password
    const { error: checkError } = await supabase.auth.signInWithPassword({
      email: profile.email,
      password: currentPassword,
    });

    if (checkError) {
      setErrorMessage("The current password is not correct.");
      setSaving(false);
      return;
    }

    // 2. Save the new password
    const { error: updateError } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (updateError) {
      setErrorMessage(updateError.message);
      setSaving(false);
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowPasswords(false);
    setSuccessMessage(
      "Your password was changed. Use the new one the next time you sign in."
    );
    setSaving(false);
  }

  const passwordType = showPasswords ? "text" : "password";

  return (
    <section className="p-8">
      <div className="mb-8">
        <h1 className="font-serif text-3xl text-[#003B7A]">My Account</h1>
        <div className="mt-3 h-0.5 w-12 rounded-full bg-[#FFC72C]" />
        <p className="mt-3 text-sm text-slate-500">
          Your details, and a way to change your password.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : loadError || !profile ? (
        <p className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError || "Could not load your account."}
        </p>
      ) : (
        <div className="max-w-2xl space-y-8">
          {/* Details */}
          <div className="rounded-md border border-slate-300 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-800">Your details</h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Name</dt>
                <dd className="mt-0.5 text-sm text-slate-800">
                  {profile.name || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Email</dt>
                <dd className="mt-0.5 break-all text-sm text-slate-800">
                  {profile.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Position</dt>
                <dd className="mt-0.5 text-sm text-slate-800">
                  {profile.position || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Roles</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {profile.roles.length === 0 ? (
                    <span className="text-sm text-slate-500">No role</span>
                  ) : (
                    profile.roles.map((r) => (
                      <span
                        key={`${r.role_name}-${r.department}`}
                        className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700"
                      >
                        {r.role_name}
                        {r.department ? ` · ${r.department}` : ""}
                      </span>
                    ))
                  )}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-slate-500">
              To change your name, roles, or department, contact the ITRO
              office.
            </p>
          </div>

          {/* Change password */}
          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-md border border-slate-300 bg-white p-6"
          >
            <h2 className="text-lg font-bold text-slate-800">
              Change your password
            </h2>

            <div>
              <label htmlFor="currentPassword" className={labelClass}>
                Current password
              </label>
              <input
                id="currentPassword"
                type={passwordType}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="newPassword" className={labelClass}>
                New password
              </label>
              <input
                id="newPassword"
                type={passwordType}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClass}
              />
              <p className="mt-1 text-xs text-slate-500">
                At least 8 characters.
              </p>
            </div>

            <div>
              <label htmlFor="confirmPassword" className={labelClass}>
                Confirm new password
              </label>
              <input
                id="confirmPassword"
                type={passwordType}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputClass}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(e) => setShowPasswords(e.target.checked)}
              />
              Show passwords
            </label>

            {errorMessage && (
              <p className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
                {errorMessage}
              </p>
            )}
            {successMessage && (
              <p className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
                {successMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#003B7A] px-6 py-2.5 text-sm font-semibold text-white transition hover:brightness-125 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Change password"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
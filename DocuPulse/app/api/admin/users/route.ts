import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const ALLOWED_ROLES = [
  "Requestor",
  "Department Head",
  "Finance",
  "Academic Services",
  "Executive Director",
  "Logistics",
  "ITRO",
];

type RoleInput = { roleName: string; department: string };

type UpdateUserBody = {
  id: string;
  firstName: string;
  lastName: string;
  contactNumber?: string;
  positionTitle?: string;
  roles: RoleInput[];
  newPassword?: string;
  disabled?: boolean;
};

function makeAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

type AdminClient = NonNullable<ReturnType<typeof makeAdminClient>>;

type ItroCheck =
  | { ok: true; callerId: string }
  | { ok: false; response: NextResponse };

// Is the caller signed in and an ITRO user?
async function requireItro(
  admin: AdminClient,
  request: Request
): Promise<ItroCheck> {
  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not signed in." }, { status: 401 }),
    };
  }

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not signed in." }, { status: 401 }),
    };
  }

  const { data: roles } = await admin
    .from("user_roles")
    .select("role_name")
    .eq("user_id", data.user.id);

  if (!(roles ?? []).some((r) => r.role_name === "ITRO")) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Only ITRO can manage accounts." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, callerId: data.user.id };
}

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

// GET: which accounts are disabled? (the browser cannot read this itself)
export async function GET(request: Request) {
  const admin = makeAdminClient();
  if (!admin) return fail("The server is not configured.", 500);

  const check = await requireItro(admin, request);
  if (!check.ok) return check.response;

  const { data, error } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (error) return fail("Could not read the account status.", 500);

  const now = Date.now();
  const disabledIds = data.users
    .filter((u) => u.banned_until && new Date(u.banned_until).getTime() > now)
    .map((u) => u.id);

  return NextResponse.json({ disabledIds });
}

// POST: update one account
export async function POST(request: Request) {
  const admin = makeAdminClient();
  if (!admin) return fail("The server is not configured.", 500);

  const check = await requireItro(admin, request);
  if (!check.ok) return check.response;

  let body: UpdateUserBody;
  try {
    body = (await request.json()) as UpdateUserBody;
  } catch {
    return fail("Invalid request.", 400);
  }

  const id = (body.id ?? "").trim();
  const firstName = (body.firstName ?? "").trim();
  const lastName = (body.lastName ?? "").trim();
  const contactNumber = (body.contactNumber ?? "").trim();
  const positionTitle = (body.positionTitle ?? "").trim();
  const newPassword = body.newPassword ?? "";
  const roles = Array.isArray(body.roles) ? body.roles : [];

  if (!id) return fail("No account was chosen.", 400);
  if (!firstName || !lastName) {
    return fail("First name and last name are required.", 400);
  }
  if (newPassword && newPassword.length < 8) {
    return fail("The new password must be at least 8 characters.", 400);
  }
  if (roles.length === 0) {
    return fail("Give the account at least one role.", 400);
  }
  for (const r of roles) {
    if (!ALLOWED_ROLES.includes(r.roleName) || !(r.department ?? "").trim()) {
      return fail("Each role needs a valid role name and a department.", 400);
    }
  }

  // Lock-out protection for the person making the change
  if (id === check.callerId) {
    if (body.disabled === true) {
      return fail("You cannot disable your own account.", 400);
    }
    if (!roles.some((r) => r.roleName === "ITRO")) {
      return fail("You cannot remove your own ITRO role.", 400);
    }
  }

  // Does this account exist?
  const { data: target } = await admin
    .from("users")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (!target) return fail("That account was not found.", 404);

  // 1. Profile details
  const { error: profileError } = await admin
    .from("users")
    .update({
      first_name: firstName,
      last_name: lastName,
      contact_number: contactNumber || null,
      position_title: positionTitle || null,
    })
    .eq("id", id);

  if (profileError) {
    return fail(`Could not save the details: ${profileError.message}`, 500);
  }

  // 2. Roles: remember the old ones, replace them, restore if it fails
  const { data: oldRoles } = await admin
    .from("user_roles")
    .select("role_name, department")
    .eq("user_id", id);

  const { error: deleteError } = await admin
    .from("user_roles")
    .delete()
    .eq("user_id", id);

  if (deleteError) {
    return fail(`Could not update the roles: ${deleteError.message}`, 500);
  }

  const { error: insertError } = await admin.from("user_roles").insert(
    roles.map((r) => ({
      user_id: id,
      role_name: r.roleName,
      department: r.department.trim(),
    }))
  );

  if (insertError) {
    if (oldRoles && oldRoles.length > 0) {
      await admin
        .from("user_roles")
        .insert(oldRoles.map((r) => ({ user_id: id, ...r })));
    }
    return fail(`Could not update the roles: ${insertError.message}`, 500);
  }

  // 3. Password and disabled status (Supabase Auth)
  const authChanges: { password?: string; ban_duration?: string } = {};
  if (newPassword) authChanges.password = newPassword;
  if (typeof body.disabled === "boolean") {
    authChanges.ban_duration = body.disabled ? "876000h" : "none";
  }

  if (Object.keys(authChanges).length > 0) {
    const { error: authError } = await admin.auth.admin.updateUserById(
      id,
      authChanges
    );
    if (authError) {
      return fail(
        `Details and roles were saved, but the password or status could not be changed: ${authError.message}`,
        500
      );
    }
  }

  return NextResponse.json({ ok: true });
}
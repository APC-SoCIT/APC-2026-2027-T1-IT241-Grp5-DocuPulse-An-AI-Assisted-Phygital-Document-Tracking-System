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

type CreateUserBody = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  contactNumber?: string;
  positionTitle?: string;
  roles: RoleInput[];
};

function makeAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(request: Request) {
  const admin = makeAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "The server is not configured." },
      { status: 500 }
    );
  }

  // 1. Who is calling? They must be signed in and have the ITRO role.
  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { data: caller, error: callerError } = await admin.auth.getUser(token);
  if (callerError || !caller.user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const { data: callerRoles } = await admin
    .from("user_roles")
    .select("role_name")
    .eq("user_id", caller.user.id);

  const isItro = (callerRoles ?? []).some((r) => r.role_name === "ITRO");
  if (!isItro) {
    return NextResponse.json(
      { error: "Only ITRO can create accounts." },
      { status: 403 }
    );
  }

  // 2. Read and check what was sent.
  let body: CreateUserBody;
  try {
    body = (await request.json()) as CreateUserBody;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const firstName = (body.firstName ?? "").trim();
  const lastName = (body.lastName ?? "").trim();
  const contactNumber = (body.contactNumber ?? "").trim();
  const positionTitle = (body.positionTitle ?? "").trim();
  const roles = Array.isArray(body.roles) ? body.roles : [];

  if (!email.endsWith("@apc.edu.ph")) {
    return NextResponse.json(
      { error: "Email must end with @apc.edu.ph." },
      { status: 400 }
    );
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 }
    );
  }
  if (!firstName || !lastName) {
    return NextResponse.json(
      { error: "First name and last name are required." },
      { status: 400 }
    );
  }
  if (roles.length === 0) {
    return NextResponse.json(
      { error: "Give the account at least one role." },
      { status: 400 }
    );
  }
  for (const r of roles) {
    if (!ALLOWED_ROLES.includes(r.roleName) || !(r.department ?? "").trim()) {
      return NextResponse.json(
        { error: "Each role needs a valid role name and a department." },
        { status: 400 }
      );
    }
  }

  // 3. Create the login (Supabase Auth).
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

  if (createError || !created.user) {
    return NextResponse.json(
      { error: createError?.message ?? "Could not create the login." },
      { status: 400 }
    );
  }

  const newId = created.user.id;

  // 4. Create the profile row.
  const { error: userError } = await admin.from("users").insert({
    id: newId,
    email,
    first_name: firstName,
    last_name: lastName,
    contact_number: contactNumber || null,
    position_title: positionTitle || null,
  });

  if (userError) {
    await admin.auth.admin.deleteUser(newId);
    return NextResponse.json(
      { error: `Could not save the profile: ${userError.message}` },
      { status: 500 }
    );
  }

  // 5. Create the role rows.
  const { error: roleError } = await admin.from("user_roles").insert(
    roles.map((r) => ({
      user_id: newId,
      role_name: r.roleName,
      department: r.department.trim(),
    }))
  );

  if (roleError) {
    await admin.from("users").delete().eq("id", newId);
    await admin.auth.admin.deleteUser(newId);
    return NextResponse.json(
      { error: `Could not save the roles: ${roleError.message}` },
      { status: 500 }
    );
  }

  return NextResponse.json({ id: newId, email });
}
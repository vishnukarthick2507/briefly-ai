import { NextResponse } from "next/server";
import { route, requireUser, dbError, parseJson } from "@/lib/server/api";
import { z } from "zod";
import { profileUpdateSchema } from "@/lib/workflow/schemas";

// GET current user's profile
export const GET = route(async (request: Request) => {
  const ctx = await requireUser();
  const { data, error } = await ctx.supabase
    .from("profiles")
    .select("id, full_name, email, phone, company, role, created_at, updated_at")
    .eq("id", ctx.user.id)
    .maybeSingle();
  if (error) dbError("profile.get", error);
  if (!data) {
    return NextResponse.json({ success: false, data: null, error: { message: "Profile not found." } }, { status: 404 });
  }
  return NextResponse.json({
    success: true,
    data: {
      id: data.id,
      fullName: data.full_name ?? "",
      email: data.email ?? "",
      phone: data.phone ?? "",
      company: data.company ?? "",
      role: data.role,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    },
    error: null,
  });
});

// PUT update current user's profile
const profileUpdateExtendedSchema = z.object({
  fullName: z.string().trim().min(2, "Name must be at least 2 characters.").max(120, "Name must be at most 120 characters."),
  phone: z.string().trim().max(30, "Phone must be at most 30 characters.").optional(),
  company: z.string().trim().max(200, "Company must be at most 200 characters.").optional(),
});

export const PUT = route(async (request: Request) => {
  const ctx = await requireUser();
  const body = await parseJson(request, profileUpdateExtendedSchema);
  const { data, error } = await ctx.supabase
    .from("profiles")
    .update({
      full_name: body.fullName,
      phone: body.phone ?? "",
      company: body.company ?? "",
      updated_at: new Date().toISOString(),
    })
    .eq("id", ctx.user.id)
    .select("id, full_name, email, phone, company, role, created_at, updated_at")
    .single();
  if (error) dbError("profile.update", error);
  return NextResponse.json({
    success: true,
    data: {
      id: data.id,
      fullName: data.full_name ?? "",
      email: data.email ?? "",
      phone: data.phone ?? "",
      company: data.company ?? "",
      role: data.role,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    },
    error: null,
  });
});

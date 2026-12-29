import { NextResponse } from "next/server";
import { route, parseJson, requireUser, requireSignedInAdmin, dbError, uuidParam } from "@/lib/server/api";
import { roleUpdateSchema } from "@/lib/workflow/schemas";

export const PATCH = route(async (request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  requireSignedInAdmin(ctx);
  const userId = uuidParam(id, "user identifier");
  const body = await parseJson(request, roleUpdateSchema);
  const { data, error } = await ctx.supabase.rpc("admin_set_user_role", {
    p_user_id: userId,
    p_role: body.role,
  });
  if (error) dbError("admin_set_user_role", error);
  return NextResponse.json({ success: true, data, error: null });
});

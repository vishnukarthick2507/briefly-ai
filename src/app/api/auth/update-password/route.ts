import { ApiError, jsonOk, parseJson, requireUser, route } from "@/lib/server/api";
import { passwordUpdateSchema } from "@/lib/workflow/schemas";

export const POST = route(async (request: Request) => {
  const ctx = await requireUser();
  const body = await parseJson(request, passwordUpdateSchema);
  const { error } = await ctx.supabase.auth.updateUser({ password: body.password });
  if (error) {
    throw new ApiError(400, "VALIDATION_ERROR", "The password could not be updated. Request a new reset link and try again.");
  }
  return jsonOk({ updated: true });
});

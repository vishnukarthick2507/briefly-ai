import { NextResponse } from "next/server";
import { route, requireUser, requireAdmin, uuidParam } from "@/lib/server/api";
import { retryNotification } from "@/lib/email/service";

export const POST = route(async (_request: Request, context: { params: Promise<{ id: string }> }) => {
  const { id } = await context.params;
  const ctx = await requireUser();
  await requireAdmin(ctx);
  const result = await retryNotification(uuidParam(id, "notification identifier"));
  return NextResponse.json({ success: true, data: result, error: null });
});

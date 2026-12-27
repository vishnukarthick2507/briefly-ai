import { NextResponse } from "next/server";

/** Customer signup was removed. Public customers start projects without accounts. */
export function POST() {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error: {
        code: "CUSTOMER_AUTH_REMOVED",
        message: "Customer accounts are not needed. Start a project without signing up.",
      },
    },
    { status: 410 },
  );
}

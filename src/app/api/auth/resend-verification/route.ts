import { NextResponse } from "next/server";

/** Customer email verification was removed. Public customers use no email. */
export function POST() {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error: {
        code: "CUSTOMER_AUTH_REMOVED",
        message: "Customer email verification is not used. Open the workspace without signing in.",
      },
    },
    { status: 410 },
  );
}

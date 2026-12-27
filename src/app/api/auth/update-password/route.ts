import { NextResponse } from "next/server";

/** Customer password update was removed. Public customers use no password. */
export function POST() {
  return NextResponse.json(
    {
      success: false,
      data: null,
      error: {
        code: "CUSTOMER_AUTH_REMOVED",
        message: "Customer passwords are not used. Open the workspace without signing in.",
      },
    },
    { status: 410 },
  );
}

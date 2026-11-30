import { NextResponse } from "next/server";

// Fallback for "Share → Arthavi" before the service worker is installed: the file can't be
// handed to the page from here, so just open the CAS upload screen.
export function POST(req: Request) {
  return NextResponse.redirect(new URL("/holdings/mutual-funds?import=1", req.url), 303);
}

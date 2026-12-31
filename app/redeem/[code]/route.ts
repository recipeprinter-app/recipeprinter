import { NextResponse, type NextRequest } from "next/server";
import { GIFT_CODE_COOKIE, normalizeGiftCode } from "@/lib/giftProduct";

/**
 * What a gift card's QR code opens. Whoever has the code can redeem the gift, so it goes into a
 * cookie no script can read and the page opens at an address without it: PostHog and the ad tags
 * keep every address they see. `card` says to show the gift from the link; /redeem alone is the
 * empty box, for a code typed in by hand.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = normalizeGiftCode((await params).code);
  // Relative, so it stays on the address the cook opened: `request.url` can name another host, where
  // they'd be signed out and the cookie wouldn't follow.
  const response = new NextResponse(null, { status: 302, headers: { Location: code ? "/redeem?card=1" : "/redeem" } });
  if (code) {
    response.cookies.set(GIFT_CODE_COOKIE, code, {
      path: "/redeem",
      maxAge: 24 * 60 * 60,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
  }
  response.headers.set("X-Robots-Tag", "noindex");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

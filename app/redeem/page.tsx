import type { Metadata } from "next";
import { cookies } from "next/headers";
import { RedeemPage } from "@/components/gift/RedeemPage";
import { GIFT_CODE_COOKIE } from "@/lib/giftProduct";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Redeem a gift card",
  description: "Enter the code from your RecipePrinter gift card to start making cookbooks or recipe cards. There's nothing to pay and nothing renews.",
  path: "/redeem",
});

/** Opened from a gift card's link (`[code]/route.ts`), it starts with that gift. */
export default async function Page({ searchParams }: { searchParams: Promise<{ card?: string }> }) {
  const code = (await searchParams).card ? (await cookies()).get(GIFT_CODE_COOKIE)?.value : undefined;
  return <RedeemPage initialCode={code ?? ""} />;
}

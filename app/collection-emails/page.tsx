import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmailsOff } from "@/app/collection-emails/EmailsOff";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { collectRecipesLive } from "@/lib/collectRecipesLive";
import { pageMetadata } from "@/lib/seo";

// One person's own link, so never indexed.
export const metadata: Metadata = {
  ...pageMetadata({
    title: "Recipe collection emails",
    description: "Turn off emails about new recipes for one cookbook.",
    path: "/collection-emails",
  }),
  robots: { index: false, follow: false },
};

/** Where "Turn off emails for this cookbook" in an organizer's email lands. */
export default function CollectionEmailsPage() {
  if (!collectRecipesLive()) notFound();
  return (
    <div className="flex min-h-dvh flex-col bg-page text-ink">
      <SiteHeader sticky chrome="page" />
      <main className="mx-auto w-full max-w-xl flex-1 px-cp-4 py-cp-6 sm:px-cp-6 sm:py-cp-8">
        <EmailsOff />
      </main>
      <SiteFooter />
    </div>
  );
}

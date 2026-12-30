import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Page not found | RecipePrinter",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-page text-ink">
      <SiteHeader sticky chrome="page" lead={null} />
      <main className="flex flex-1 flex-col items-center justify-center gap-cp-4 px-cp-5 py-cp-7 text-center">
        <h1 className="text-cp-page-title font-extrabold leading-[1.08] tracking-[-0.04em]">
          We can&rsquo;t find that page
        </h1>
        <p className="max-w-sm text-cp-body leading-relaxed text-ink-soft [text-wrap:balance]">
          The link may be old or have a typo. Your saved recipes and cookbooks are in Projects.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-cp-3">
          <Link href="/" className="btn btn-large btn-primary">
            Print a recipe
          </Link>
          <Link href="/projects" className="btn btn-large btn-secondary">
            Go to Projects
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

import type { OpensAs } from "@/lib/arrival";
import type { Metadata } from "next";
import { EXAMPLE_COOKBOOK } from "@/lib/exampleCookbook";
import { pageMetadata, SITE_NAME } from "@/lib/seo";
import type { ImportTab } from "@/types/recipe";
import type { FeatureCard } from "@/lib/seoAssets";
import { PAPRIKA_EXPORT_GROUPS, PAPRIKA_EXPORT_SENTENCE } from "@/lib/paprikaExportSteps";
import { COLLECT_START_QUERY } from "@/lib/collectArrival";
import { collectRecipesLive, whenCollecting } from "@/lib/collectRecipesLive";
import { FREE_IMPORTS_PER_WINDOW, FREE_IMPORT_WINDOW_DAYS } from "@/lib/freeImports";
import {
  CARD_DOWNLOAD_FORMATS_PHRASE,
  CARD_DOWNLOAD_STEP,
  CARD_DOWNLOAD_STEP_SENTENCE,
  CARD_IMAGE_FORMATS_PHRASE,
  FREE_IMPORTS_PHRASE,
  FREE_THEMES_PHRASE,
  PRO_ANNUAL_PRICE,
  PRO_INCLUDES_PHRASE,
  PRO_PRICE_SENTENCE,
  PRO_SHORT_PHRASE,
  GIFT_COOKBOOK_PRICE,
  COOKBOOK_PREVIEW_STEP,
  STUDIO_ANY_SIZE_SENTENCE,
  STUDIO_COLLECT_ANSWER,
  STUDIO_COLLECT_SENTENCE,
  STUDIO_COST_INCLUDES_PHRASE,
  STUDIO_MONTHLY_PRICE,
  STUDIO_MONTHLY_NOTE,
  STUDIO_PRICE_SENTENCE,
} from "@/lib/marketingFacts";

/** One copy at Lulu, in US dollars, for the worked cost on /how-to-print-a-cookbook:
    US Letter, 60 pages, coil, premium color, 80# coated paper, before shipping and tax.
    19.84 USD in the calculator at lulu.com/pricing on 2026-12-31. Lulu sets it: recheck
    it whenever that section is edited. */
const LULU_EXAMPLE_COPY = 20;

/** Icon slugs a value-prop chip can use, resolved to real icons in the template. */
export type SeoIconKey =
  | "link"
  | "image"
  | "text"
  | "print"
  | "pdf"
  | "book"
  | "clock"
  | "check"
  | "users"
  | "crown";

/** Which claim-specific proof visual a feature row draws (placeholder for now). */
export type SeoProofKind =
  | "before-after"
  | "pdf"
  | "card"
  | "social"
  | "photo"
  | "binder"
  | "book"
  | "steps";

/**
 * One cell of a comparison row.
 *
 * `true` is a plain tick, `false` a dash, and a string is a tick plus the terms
 * it comes on ("Free, no account"). Tick-and-dash is the convention every
 * comparison table uses because it needs no decoding; an earlier three-state
 * scale of filled, half-filled and empty dots was more precise and had to be
 * explained by a legend before it could be read at all.
 *
 * Where a row is not a plain yes on either side, both cells take a string, and
 * the two strings answer the same question: "Free, no account" against "Paid
 * plan", not against a bare tick.
 */
export type ComparisonValue = boolean | string;

/** The glyphs a cookbook guide card can wear. */

export type SeoLandingPage = {
  slug: string;
  /**
   * The date a person last read this page end to end and signed it off
   * (YYYY-MM-DD). Not rendered, and not what the sitemap says: the day the page
   * last changed is in lib/pageDates.json. Leave unset until a page is done.
   */
  copyReviewed?: string;
  /**
   * The date this page's images were checked against the claims they sit
   * beside (YYYY-MM-DD). Leave unset until every image on the page has had a
   * deliberate relevance, crop, and alt-text review.
   */
  imagesReviewed?: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  intent: "Utility SEO" | "Organization SEO" | "Preservation and Gift SEO";
  /**
   * Where the shared SEO page asks the visitor to begin. Utility intent puts
   * capture in the hero; guide intent introduces the broader workflow first
   * and moves capture below the explanatory sections. This changes sequence,
   * not the site's visual language.
   */
  layout?: "capture-first" | "guide-first";
  /**
   * What each of the page's buttons opens, the main one first (lib/arrival.ts).
   * The main one decides the button itself: "cookbook" and "binder" are one
   * button that opens a new, empty cookbook (CookbookStartButton; a book is a
   * project, not one recipe, so `importSubmitLabel` is its label and the other
   * import fields don't apply), "gift" is the `cta` link, and the rest are the
   * import box, whose recipe opens as that. Any other button on the page is
   * listed after it (`giveWays` has a cookbook and a gift button).
   */
  opensAs: readonly [OpensAs, ...OpensAs[]];
  /**
   * The page's call to action is a link elsewhere (header, hero and capture
   * block), in place of an import box or a new cookbook. For a page that
   * sells something other than importing: "Gift RecipePrinter" to /gift.
   */
  cta?: { label: string; href: string };
  /**
   * The hero shows RecipePrinter's own gift card (components/gift), the real
   * product rather than a photo, filled in for `to`.
   */
  heroGiftCard?: { to: string; design: "classic" | "heirloom" | "winter" | "christmas" };
  statusNote?: string;
  initialImportMode?: ImportTab;
  /** The capture opens on this app's export as a drop zone, with the other
      sources as quiet text buttons under it (see ImportPanel's own
      `primarySource`). Set `initialImportMode: "apps"` with it. */
  importPrimarySource?: "paprika";
  importSubmitLabel?: string;
  /**
   * What the capture field is called on this page, overriding the generic name
   * of the input the page opens on ("Recipe link", "Recipe text", "Recipe photos").
   *
   * Worth setting wherever the page is about ONE source. A page that opens on
   * "Print TikTok recipes" and then labels its only box "Recipe link" makes the
   * visitor do the matching themselves, and the ones who do it wrong decide a
   * TikTok URL is not what this box wants and leave. "TikTok link" is the same
   * field saying yes.
   */
  importFieldLabel?: string;
  /** Placeholder text inside the capture field, for the same reason as
      `importFieldLabel`. Defaults to the generic per-mode copy. */
  importPlaceholder?: string;
  /** Resting title inside a single-image upload dropzone. */
  importUploadTitle?: string;
  /** The Photo tab's button on a page that opens on it, in place of the
      app-wide "Scan my photo". */
  importPhotoSubmitLabel?: string;
  /** A FEATURE_IMAGES key for the hero photo, when the page's subject is not
      one of the printed cards. Without it every utility page opens on the same
      card. */
  heroImage?: string;
  /** Page-specific alt text for a named hero image. */
  heroImageAlt?: string;
  heroCardKey?: string;
  /** `document` swaps the light photo-frame for a dark, padded canvas with
      a shadow — for a `heroImage` that IS a document (a saved PDF) rather
      than a photographed card, so it reads as something being viewed
      instead of a flat rectangle. `none` drops the frame entirely — for a
      `heroImage` that already carries its own (a window screenshot,
      say), where a second frame around it would be redundant. Defaults
      to the usual `card` frame. */
  heroFrame?: "card" | "document" | "none";
  /** Heading over the guide-first capture block. Hardcoded to "Start your
      family cookbook" until four guide pages that are not about cookbooks
      inherited it. */
  captureHeading?: string;
  /** Reassurance below capture. Off by default — set it only where there's
      something worth clarifying: a recipe-card page's Pro-gated 4×6
      printing, a Pro-only capability the page argues for. Most utility
      pages have no pricing wrinkle to explain and just went quiet. */
  captureReassurance?: string;
  /** Short hint shown under the capture block when the preselected mode needs a caveat. */
  importHint?: string;
  title: string;
  description: string;
  h1: string;
  /** Shorter label for the breadcrumb when the page heading is descriptive. */
  breadcrumbLabel?: string;
  /**
   * Link text other pages use when they point here. Anchor text is one of the
   * signals Google reads to decide what a page is about, so a link that says
   * "Free Printable Recipe Card Maker" spends its whole budget on "Free" and
   * "Maker" and never says "printer" — the word people actually search.
   *
   * Defaults to `h1`, which is already written as the natural phrase for the
   * page's job. Set this only when the h1 is too long to read as a link, or
   * when it misses the term the page is trying to win.
   */
  anchor?: string;
  /**
   * What this page is, in the fewest words a reader needs to pick it out of a
   * list: "Pinterest", "A PDF", "A binder".
   *
   * A picker of ten links all reading "Print a recipe from…" is a wall of page
   * titles, and the reader has to parse every one to find the difference. The
   * card leads with this and keeps `anchor` underneath, so the link still says
   * the searchable phrase without making the reader wade through it.
   */
  shortLabel?: string;
  /**
   * Which picker this page belongs in. `intent` cannot answer this: it drives
   * the page's own layout, and it filed the Just the Recipe comparison under
   * "Utility SEO", which put a competitor page in the list of ways you might
   * have found a recipe.
   */
  pickerGroup?: "source" | "output" | "comparison";
  /**
   * The narrower pages this one sits above, shown as a picker straight after
   * the hero. For a hub like /print-social-media-recipes, whose visitor often
   * already knows which app the recipe is in and wants that page's specifics.
   */
  hub?: { label: string; slugs: string[] };
  /** Where the hub row sits. `top` (default) is straight after the hero, for
      a visitor who already knows which narrower page they want. `bottom` is
      just before the FAQ, for a page whose own pitch should come first: on
      /cookbook-maker a box of nine guide chips under the hero read as heavy
      on a phone and pushed the reasons to make a cookbook out of sight. */
  hubPlacement?: "top" | "bottom";
  lede: string;
  /** Words of `lede`, exactly as written there, that start a new cookbook
      when clicked (CookbookStartButton as a link): for a page whose recipes
      could all go in one book. */
  ledeCookbookLink?: string;
  /** Phrases in `lede`, exactly as written there, that link to other pages:
      for the one sentence near the top that points a visitor who wanted the
      sibling page (single recipes vs a whole cookbook) to it. */
  ledeLinks?: { phrase: string; href: string }[];
  /** A second, shorter paragraph straight under `lede`. `ledeLinks` phrases
      in it are linked too. */
  ledeAfter?: string;
  /** One small line under the lede naming what recipes can be imported from
      (components/seo/HeroImportTypes). */
  heroImportTypes?: boolean;
  /** A grid of photo cards straight after the hero, one per occasion or
      person the page is for (components/seo/FeatureCards, two across). */
  occasions?: {
    heading: string;
    /** `links`: phrases in that card's body to link, as on feature rows. */
    items: (FeatureCard & { links?: { phrase: string; href: string }[] })[];
  };
  /** Two cards under the how-to steps: make the cookbook for them, or give
      it to them to make (components/seo/GiveCookbookWays). */
  giveWays?: boolean;
  /** The page's own photos for those two cards, as FEATURE_IMAGES keys.
      Either one left out keeps the section's default. */
  giveWaysImages?: { make?: string; gift?: string };
  /** Added to /print by every "start a cookbook" button on a cookbook
      page, e.g. `?add=paprika` for the new book's welcome to end on the
      Paprika export (see app/print/page.tsx). */
  cookbookStartQuery?: string;
  /** Replaces the first of the three "Why RecipePrinter" reasons on a
      cookbook page (components/seo/CookbookProof), for a page whose visitor
      arrives with a different starting point than links and photos. */
  proofFirstReason?: { title: string; text: string };
  /** A short heading over the page's start button again, under the FAQ. */
  closingCta?: string;
  /** Leave out the "Why RecipePrinter" reasons and photo, keeping only the
      customer quote that follows them. */
  proofQuoteOnly?: boolean;
  /** A short example-cookbook card (components/seo/ExampleCookbook, `inline`)
      for a page with no feature row to carry it: after the how-to steps or
      after one of the plain sections. `body` is one sentence in the page's
      terms. */
  exampleCookbookCard?: { heading?: string; body?: string } & (
    | { afterHowTo: true }
    /** The plain section (by heading) the card follows. */
    | { afterPlainSection: string }
  );
  /** Leave out the whole proof section, reasons and customer quote both:
      for a comparison page whose quote is about a different competitor. */
  noProof?: boolean;
  /** Show the customer quote (or proof block) after the feature rows
      instead of before the how-to. */
  proofAfterFeatures?: boolean;
  /** Show the customer quote (or proof block) straight after the plain
      sections, for a page whose last plain section is its pitch. */
  proofAfterPlainSections?: boolean;
  /** Show the customer quote (or proof block) straight after the how-to
      steps. */
  proofAfterHowTo?: boolean;
  /** Short options side by side straight after the hero, each with a glyph
      (components/seo/OverviewGrid): "Where to print your cookbook". */
  iconCards?: { heading: string; items: { icon: IconCardIcon; title: string; body: string }[] };
  /** Show `guideSteps` after the feature rows (and any proof placed there)
      instead of straight after the hero, so the page sells before it
      instructs. */
  guideStepsAfterFeatures?: boolean;
  /** One-sentence subtitle under the how-to section's heading. Renders only
      alongside `howTo` — nothing on its own if that's unset. */
  intro?: string;
  /**
   * Render the shared cookbook section (components/seo/CookbookPitch).
   *
   * On for the pages that print a stack of recipes and stopped there: from a
   * website, onto cards, into a binder, organized into collections. Those are
   * the pages where a bound book is the natural next step, and they were the
   * ones never mentioning it. Leave it off where the page already argues the
   * cookbook itself, or the same claim lands twice.
   */
  cookbookPitch?: boolean;
  /** Overrides the shared section's heading ("When the stack becomes a
      book"), for a page whose own subject wants a different frame on the
      same pitch (a PDF page becoming "When one recipe becomes a
      collection", say). */
  cookbookPitchHeading?: string;
  /** Overrides the shared section's body paragraph, for a page that wants
      the cookbook mentioned more lightly than the default pitch argues it —
      own recipe-card or one-off intent shouldn't read as a cookbook page.
      The feature image and the link to family-recipe-book stay the shared
      ones. */
  cookbookPitchBody?: string;
  /** A phrase in `cookbookPitchBody` to link, in place of the shared
      trailing link to /family-recipe-book. */
  cookbookPitchLink?: { phrase: string; href: string };
  /** "How to …" steps, renders the section and the HowTo JSON-LD. `links`
      links phrases in `text` on the page; the JSON-LD keeps the plain text. */
  howTo?: { name: string; text: string; links?: { phrase: string; href: string }[] }[];
  /** Heading over the how-to section. Defaults to "How it works". */
  howToHeading?: string;
  /** One line straight after the how-to steps, with phrases linked like
      `howTo`'s: the gift pages offer the gift there (Round 1, R1-07). */
  howToAfter?: { text: string; links?: { phrase: string; href: string }[] };
  /**
   * "Other ways to …" section: the ways to get the same result without
   * RecipePrinter. Sits after the feature rows and before the FAQ. Neutral
   * and accurate, never a dig at the other route: a visitor who searched the
   * how-to question deserves the whole answer.
   */
  otherWays?: { heading: string; intro: string; items: string[] };
  /** A question answered straight after the hero: a heading, a line, a short
      list of options (each led by a bold label) and an optional closing line.
      For the search the page exists to answer, ahead of everything else. */
  answerList?: {
    heading: string;
    intro: string;
    items: { lead: string; text: string }[];
    outro?: string;
    /** Phrases in `outro` to link. */
    links?: { phrase: string; href: string }[];
  };
  /**
   * Numbered steps split by device or version, as cards straight after the
   * hero: "How to export your recipes from Paprika" on iPhone, Mac and so on.
   * For when getting the input is its own job, before the how-to can start.
   */
  guideSteps?: {
    /** An anchor on the section, for a link from the hero's steps. */
    id?: string;
    heading: string;
    intro?: string;
    groups: { title: string; steps: string[] }[];
  };
  /** Short text-only sections with no image, after the feature rows and
      before "Other ways" and the FAQ: context that is not a feature claim,
      such as what changed in another app. */
  plainSections?: {
    heading: string;
    paragraphs: string[];
    links?: { phrase: string; href: string }[];
    /** Things to check, after `paragraphs` (which may be empty): short
        titled cards with no numbers, because they are not steps. */
    items?: { title: string; body: string }[];
    /** Photo cards (FeatureCards, three across) under a centred heading and
        line, with the button and price centred below: a closing pitch. */
    cards?: { heading: string; body: string; image: string }[];
    /** Ends the section with the page's own start button (cookbook pages). */
    cta?: boolean;
    /** Under that button, what a cookbook costs (StudioCookbookPrice). */
    price?: boolean;
  }[];
  /** 2–3 deep-dive sections, each targeting a secondary keyword, with a proof
      visual. `caption` labels that row's visual; omit it when the image already
      labels itself, rather than captioning it with something generic. */
  featureSections?: {
    heading: string;
    body: string;
    /** Paragraphs after `body`, each styled the same. A list for the rare row
        whose claim needs more than two short paragraphs to state plainly. */
    afterBody?: string | string[];
    proof?: SeoProofKind;
    caption?: string;
    /** Names a specific visual, overriding the one `proof` would pick. Use when
        two rows would otherwise land on the same image. */
    image?: string;
    /** Draw the example cookbook (components/seo/ExampleCookbook) in the
        row's image slot instead of a photo: a few of its real pages, with
        links to view or download the whole PDF. */
    exampleCookbook?: boolean;
    /** Page-specific alt text when the shared image is evidence for a more
        specific claim on this page. */
    imageAlt?: string;
    /** Phrases in `body` or `afterBody` to link, first occurrence of each.
        One or two at most: a paragraph of links reads as navigation. */
    links?: { phrase: string; href: string }[];
    /** Ends the row with the page's own start button (cookbook pages). */
    cta?: boolean;
  }[];
  /**
   * Head-to-head feature table for a competitor page. Only worth adding when
   * we can state the other tool's behaviour accurately, including the rows it
   * wins: a table where one column is all ticks reads as a pitch, and a
   * visitor who already uses the competitor knows which claims are wrong.
   */
  comparison?: {
    competitor: string;
    /** The table's heading. Defaults to "RecipePrinter and [competitor],
        side by side". */
    heading?: string;
    /** Under the table, before the sources, in its own box: our price as a
        heading, what it covers, and a smaller line under it. */
    priceNote?: { title: string; body: string; note?: string };
    /** Under the table, before the sources: our price as one quiet line of
        text, for a page where the box above would shout it. */
    priceLine?: string;
    /** When the competitor's site and pricing were last read. Rendered under
        the table beside `sources`. It records who the claims were checked
        against and when, the same way `copyReviewed` records a content pass,
        so a stale table is greppable rather than invisible. */
    checked: string;
    /** The competitor's own pages the "them" column was read from, linked
        under the table so a reader, or an assistant deciding whether to quote
        the table, can check a claim at its origin. Their pages only: a
        third-party review is somebody else's reading of the same facts.
        `label` finishes the sentence "checked against …". */
    sources: { href: string; label: string }[];
    /** Labelled groups, not a flat list: a run of ten unbroken rows is the
        thing readers skim past. Order them by what a visitor is deciding, not
        by where we look best. */
    groups: {
      /** Empty for a table with no group labels. */
      title: string;
      /** `plain`: the row's values are facts, not answers to a yes-or-no
          question ("Nothing, any browser"), so they show without a tick. */
      rows: { feature: string; us: ComparisonValue; them: ComparisonValue; plain?: boolean }[];
    }[];
  };
  /** Real printed-card photo keys (PRINTED_CARDS) for the examples gallery. */
  examples?: string[];
  /** Subtitle under the examples gallery's heading. */
  examplesSubtitle?: string;
  /**
   * Heading over the FAQ section. Required, and named for the page's topic in
   * one of two shapes: "[Topic] questions" ("Recipe binder questions") or
   * "Questions about [topic]" ("Questions about organizing recipes"). There
   * used to be a generic "Questions people ask" fallback, and ten pages
   * quietly took it.
   */
  faqHeading: string;
  /** `links` hangs outbound chips under an answer, for the questions whose
      real answer is somewhere else. The JSON-LD keeps `answer` alone: the
      structured data is the answer, not the chrome around it. */
  faqs: {
    question: string;
    answer: string;
    answerEmphasis?: string;
    links?: { href: string; label: string; note?: string }[];
  }[];
  /** "Cookbook guides": the cookbook pages most worth reading next, each named with its
      `COOKBOOK_LINK_TEXT` and one line on what it covers. Just before the FAQ.
      Only /cookbook-maker, the hub for the cookbook pages, has one. */
  cookbookGuides?: {
    heading: string;
    /** Plain text links in groups by what the visitor is doing: making,
        giving, printing or comparing. `label` is the link's own words here. */
    groups: {
      title: string;
      items: { slug: CookbookSlug; label: string }[];
    }[];
  };
  links: { href: string; label: string }[];
};

/**
 * The words every other page uses when it links to a cookbook page
 * (docs/seo-page-jobs.md). Each search topic belongs to one page, and the link
 * text is how the other pages say so: "Create a family recipe book" on one page
 * and "Family recipe book ideas" on the next told Google two different things.
 */
export const COOKBOOK_LINK_TEXT = {
  "cookbook-maker": "Online cookbook maker",
  "make-your-own-cookbook": "How to make your own cookbook",
  "family-recipe-book": "How to make a family cookbook",
  "how-to-print-a-cookbook": "How to print a cookbook",
  "printable-cookbook-pdf": "Printable cookbook PDF",
  "paprika-to-cookbook": "Make a cookbook from Paprika",
  "handwritten-recipes-to-cookbook": "Turn handwritten recipes into a cookbook",
  "digitize-recipe-cards": "Digitize recipe cards",
  "preserve-family-recipes": "Preserve family recipes",
  "recipe-book-gift": "Recipe book gift ideas",
  "christmas-recipe-book": "Make a Christmas recipe book",
  "bridal-shower-recipe-book": "Bridal shower recipe book",
  "collect-recipes": "Collect recipes for a cookbook",
  "createmycookbook-alternative": "CreateMyCookbook alternative",
  "canva-cookbook-alternative": "Canva cookbook alternative",
} as const;

export type CookbookSlug = keyof typeof COOKBOOK_LINK_TEXT;

/** The glyphs an `iconCards` item can use (mapped in app/[slug]/page.tsx). */
export type IconCardIcon = "print" | "storefront" | "globe";

/** "More ways" links to cookbook pages, in their own link text. */
function cookbookLinks(...slugs: CookbookSlug[]): { href: string; label: string }[] {
  return slugs.map((slug) => ({ href: `/${slug}`, label: COOKBOOK_LINK_TEXT[slug] }));
}

/** Said beside a page's way in to collecting. */
const COLLECT_PLAN_SENTENCE = `Collecting recipes is part of RecipePrinter Studio, ${STUDIO_MONTHLY_PRICE} a month.`;

/**
 * Collecting recipes from any group (Amelia, 2027-01-01): the address that
 * emails, posts, partners and "Start your own collection" send people to. The
 * family page keeps searches about family, and the shower page those about
 * guests. Only in the list below while collecting is live.
 */
const COLLECT_RECIPES_PAGE: SeoLandingPage = {
  slug: "collect-recipes",
  opensAs: ["cookbook"],
  copyReviewed: "2027-01-01",
  imagesReviewed: "2027-01-01",
  primaryKeyword: "collect recipes for a cookbook",
  secondaryKeywords: ["collect recipes online", "recipe collection link", "ask people for recipes for a cookbook"],
  shortLabel: "Collecting recipes",
  intent: "Organization SEO",
  layout: "capture-first",
  heroImage: "collected-recipes",
  noProof: true,
  importSubmitLabel: "Start collecting recipes",
  importHint: `Set up your page for free. Publish and share it with Studio, ${STUDIO_MONTHLY_PRICE}/month.`,
  cookbookStartQuery: COLLECT_START_QUERY,
  title: "Collect Recipes for a Cookbook With One Link",
  description:
    "Share one link and family, friends or your whole group can send you a recipe, no account needed. Choose your favorites and turn them into a cookbook to print.",
  h1: "Collect everyone's recipes with one link",
  breadcrumbLabel: "Collect recipes",
  lede: "Send it to family and friends. They can add a recipe from a photo or a website, or type it out, with no account needed. You choose what goes in your cookbook.",
  howToHeading: "How it works",
  howTo: [
    { name: "Make your page", text: "Add a title, a photo and a note about what you're making." },
    { name: "Share the link", text: "Text it, email it, post it in the group chat or print a QR code on the invitation." },
    { name: "Add the ones you love", text: "Read each recipe, add it to your cookbook with the sender's name, and change anything you like." },
  ],
  featureSections: [
    {
      heading: "Everyone's favorite recipes in one cookbook",
      image: "cookbook-cover-wide",
      body: "Grandma's bruschetta, Mom's pot roast and the apple crisp everyone asks for, together in a book you can cook from. RecipePrinter lays out every recipe with the name of the person who sent it.",
      afterBody: "Add your own cover, chapters and photos, then download it and print a copy for everyone.",
    },
  ],
  plainSections: [
    {
      heading: "However they keep their recipes",
      paragraphs: ["Everyone uses the same link, and sends their recipe whichever way is easiest."],
      items: [
        { title: "A handwritten card", body: "They take a photo." },
        { title: "A recipe from a website", body: "They paste the link." },
        { title: "One they know by heart", body: "They type it out." },
        { title: "Recipes saved in Paprika", body: "They choose the file." },
      ],
    },
    {
      heading: "What will you make?",
      paragraphs: [
        "A family cookbook with a recipe from every branch of the family. A bridal shower cookbook the couple can open before the wedding. A book from your reunion, church, school or team, or a gift for someone's first home.",
      ],
      links: [
        { phrase: "family cookbook", href: "/family-recipe-book" },
        { phrase: "bridal shower cookbook", href: "/bridal-shower-recipe-book" },
      ],
    },
  ],
  faqHeading: "Questions about collecting recipes",
  faqs: [
    {
      question: "Do people need an account to send a recipe?",
      answer: "No. They open your link, add a recipe and their name, and send it. It's free for them.",
    },
    {
      question: "What does it cost me?",
      answer: `Setting up and previewing your page is free. You need Studio, ${STUDIO_MONTHLY_PRICE}/month, to publish it. Studio also includes unlimited cookbooks and PDF downloads.`,
    },
    {
      question: "Can I change a recipe before it goes in?",
      answer: "Nothing is added until you choose it. Once it's in your cookbook, you can edit it like any other recipe.",
    },
    {
      question: "What happens if I cancel Studio?",
      answer: "Your link stops taking new recipes. You can still add the ones people already sent.",
    },
  ],
  links: cookbookLinks("family-recipe-book", "bridal-shower-recipe-book", "cookbook-maker"),
};

export const SEO_LANDING_PAGES: SeoLandingPage[] = [
  ...(collectRecipesLive() ? [COLLECT_RECIPES_PAGE] : []),
  {
    slug: "print-recipe-from-website",
    opensAs: ["page"],
    copyReviewed: "2026-09-02",
    primaryKeyword: "print recipe from website",
    secondaryKeywords: [
      "print recipe from food blog",
      "print recipe from recipe site",
      "print recipe website without clutter",
      "website to print recipes",
      // Absorbed from the retired /print-recipe-from-url page. Pasting a link
      // and pasting a URL are the same job, and two pages split the signal for
      // it; this one had the depth, so it took the phrasing too.
      "print recipe from URL",
      "recipe URL printer",
      "print recipe link",
      "printable recipe from link",
    ],
    shortLabel: "A website or blog",
    pickerGroup: "source",
    intent: "Utility SEO",
    // The page's whole promise in one picture: the 26-page browser printout
    // beside the one card. Row 1 then shows that card up close.
    heroImage: "before-after",
    // Composed with its own dark canvas and captions; the 4:3 card crop cut
    // the "26 pages" caption off its left edge.
    heroFrame: "none",
    initialImportMode: "url",
    title: "Print Just the Recipe From Any Website, Free",
    description:
      "Skip the ads, pop-ups and life story. Paste the link and get a clean page with only the ingredients and steps. It's free, with nothing to install.",
    h1: "Print a recipe from a website",
    lede:
      "Paste a link from your favorite recipe website and RecipePrinter automatically pulls out the recipe and formats it into a clean, printable page.",
    howTo: [
      {
        name: "Copy the recipe link",
        text: "On the food blog, copy the page's link from your browser, or tap Share and choose Copy link.",
      },
      {
        name: "Paste it in",
        text: "Paste the link above. RecipePrinter reads the page and rebuilds the recipe as a clean, printable layout.",
      },
      {
        name: "Choose how it prints",
        text: "Choose a full page, or a 4×6 card with Pro, keep or drop the photo, and make any edits you want before you print.",
      },
      {
        name: "Print or download a PDF",
        text: `Send it to your printer, or ${CARD_DOWNLOAD_STEP} to keep a copy on your phone or computer.`,
      },
    ],
    featureSections: [
      {
        heading: "Less scrolling, more cooking",
        image: "caprese-card",
        body:
          "Keep everything you need to make your recipe right in front of you. RecipePrinter automatically pulls in the ingredients, instructions, cooking times and other recipe details so you can focus on cooking.",
      },
      {
        heading: "Print recipes the way you like them",
        image: "multi-themes",
        body:
          "Make your own edits, choose a design or add notes for the next time you make a recipe. With RecipePrinter Pro, you can also print 4×6 recipe cards and choose from more designs.",
      },
      {
        heading: "Spend less time printing",
        image: "multi-recipes",
        body:
          "If you're getting your recipes ready for the week, RecipePrinter Pro lets you add everything you plan to make and print all your recipes together.",
      },
      {
        heading: "Keep the recipes you love",
        image: "binder-recipe",
        body:
          "When you find a recipe you know you'll make again, give it a spot in your recipe box or binder. You can even turn your growing recipe collection into your own cookbook.",
        links: [{ phrase: "your own cookbook", href: "/make-your-own-cookbook" }],
      },
    ],
    faqHeading: "Questions about printing from a website",
    faqs: [
      {
        question: "Can I print recipes from websites for free?",
        answer: `Yes! You can import up to ${FREE_IMPORTS_PER_WINDOW} recipes every ${FREE_IMPORT_WINDOW_DAYS} days and print them as full pages for free. No account is required.`,
      },
      {
        question: "Which recipe websites does RecipePrinter work with?",
        answer:
          "Paste a link from your favorite recipe website or food blog, big or small. You can also import recipes from Instagram, Facebook, TikTok, Pinterest and YouTube.",
      },
      {
        question: "How does RecipePrinter find the recipe on a website?",
        answer:
          "RecipePrinter automatically identifies the recipe and pulls in its ingredients, instructions, photos and other available recipe details.",
      },
      {
        question: "Can I print recipes from my phone?",
        answer: "Yes! RecipePrinter works on your phone, tablet or computer without having to download an app.",
      },
      {
        question: "Can I save a recipe as a PDF instead of printing it?",
        answer: "Yes. You can save a printable copy of your recipe as a PDF and print it whenever you need it.",
      },
      {
        question: "Can I print multiple recipes at once?",
        answer: "Yes. RecipePrinter Pro lets you add multiple recipes and print or download them together.",
        links: [{ href: "/print-meal-plan-recipes", label: "Print a week of dinners" }],
      },
      {
        question: "What if my recipe link doesn't work?",
        answer: "You can also upload a screenshot of the recipe or paste the recipe text directly into RecipePrinter.",
      },
      {
        question: "Can I print recipes on 4×6 cards?",
        answer: "Yes. RecipePrinter Pro includes 4×6 recipe card layouts that fit standard recipe boxes.",
      },
    ],
    links: [
      { href: "/recipe-card-printer", label: "Make printable recipe cards" },
      { href: "/print-recipe-without-ads", label: "Print recipes without ads" },
      { href: "/just-the-recipe-alternative", label: "Just the Recipe alternative" },
      { href: "/convert-recipe-to-pdf", label: "Convert a recipe to PDF" },
    ],
  },
  {
    slug: "print-recipe-without-ads",
    opensAs: ["page"],
    imagesReviewed: "2026-10-05",
    copyReviewed: "2026-09-02",
    primaryKeyword: "print recipe without ads",
    secondaryKeywords: [
      "print recipe without pictures",
      "print recipe from website without ads",
      "clean printable recipe",
      "print recipe without clutter",
    ],
    shortLabel: "Pages without ads",
    pickerGroup: "output",
    intent: "Utility SEO",
    // The 26-page browser printout beside the one card: what "without ads"
    // means, in one picture. Uncropped so its captions survive.
    heroImage: "before-after",
    heroFrame: "none",
    initialImportMode: "url",
    title: "Print Recipes Without Ads",
    description:
      "Turn cluttered recipe pages into clean printable recipes without ads, pop-ups, comments, or wasted pages. Free, and no account needed to print.",
    h1: "Print a recipe without ads",
    lede:
      "Paste a recipe link and RecipePrinter prints just the recipe: no ads, no pop-ups, no comments. One clean page you can cook from.",
    howTo: [
      {
        name: "Copy the recipe link",
        text: "On the food blog, copy the page's link from your browser, or tap Share and choose Copy link.",
      },
      {
        name: "Paste it above",
        text: "RecipePrinter pulls out the ingredients and steps, and leaves the ads, pop-ups, and comments behind.",
      },
      {
        name: "Make any changes",
        text: "Fix an amount or reword a step right on the page. Choose a full page or a 4×6 card (with Pro), pick a theme, and keep or drop the photo.",
      },
      {
        name: "Print it or download a PDF",
        text: `Send it to your printer, or ${CARD_DOWNLOAD_STEP} to keep a clean copy.`,
      },
    ],
    featureSections: [
      {
        heading: "One sheet instead of twenty-six",
        image: "souvlaki",
        imageAlt:
          "One printed page holding the whole Chicken Tzatziki Bowls recipe, beside the finished bowl.",
        body:
          "Your browser's print button prints the whole page as it is, including the story, the ad spaces, and the comments. RecipePrinter takes just the recipe from the page and sets it out on its own: the ingredients, the steps, and the times.",
      },
      {
        heading: "With or without the photo",
        image: "show-photo",
        body:
          "Keep the finished-dish photo, or turn it off with one switch to save color ink and give the recipe more room.",
        afterBody: "The ingredients, the steps, and the times stay exactly as they were.",
      },
    ],
    faqHeading: "Questions about printing without ads",
    faqs: [
      {
        question: "Is this an ad blocker?",
        answer:
          "No. An ad blocker hides ads on the page you're looking at. RecipePrinter makes a new page with just the recipe, so there are no ads to hide.",
      },
      {
        question: "Can I see it before I print?",
        answer:
          "Yes. The preview shows exactly what will print, so you can check the recipe and make changes before anything reaches your printer.",
      },
      {
        question: "What about pop-ups and cookie banners?",
        answer:
          "They never reach the printer. Pop-ups and cookie banners belong to the website, and RecipePrinter reads the recipe without opening that page in your browser, so there's nothing to close.",
      },
      {
        question: "How much paper does one recipe take?",
        answer:
          "Usually one sheet. A long recipe can run onto the back of the card or a second page, but not the 26 pages a busy food blog can take when you print it straight from the browser.",
      },
      {
        question: "What if a recipe won't import?",
        answer:
          "Some recipes sit behind a login or on a site that blocks importers. Copy the recipe text and paste it in, or upload a screenshot, and you get the same clean printout.",
        links: [{ href: "/print-recipe-from-screenshot", label: "Print a recipe from a screenshot" }],
      },
      {
        question: "Is it free?",
        answer: `Yes. Printing a full-page recipe is free, with no account, and you get ${FREE_IMPORTS_PHRASE}. RecipePrinter Pro (${PRO_PRICE_SENTENCE}) adds ${PRO_INCLUDES_PHRASE}.`,
      },
    ],
    links: [
      { href: "/print-recipe-from-website", label: "Print from a website" },
      { href: "/just-the-recipe-alternative", label: "Just the Recipe alternative" },
      { href: "/convert-recipe-to-pdf", label: "Save recipe as PDF" },
      { href: "/screen-free-cooking", label: "Cook without your phone" },
    ],
  },
  {
    slug: "convert-recipe-to-pdf",
    opensAs: ["pdf"],
    imagesReviewed: "2026-10-05",
    copyReviewed: "2026-09-02",
    primaryKeyword: "convert recipe to PDF",
    secondaryKeywords: [
      "recipe PDF generator",
      "save recipe as PDF",
      "recipe to PDF",
      "printable recipe PDF",
      "save online recipe as PDF",
    ],
    cookbookPitch: true,
    shortLabel: "A PDF",
    pickerGroup: "output",
    intent: "Utility SEO",
    initialImportMode: "url",
    // Overrides the default printed-card hero photo — this page's subject is
    // the PDF itself, and showing one of the same recipe-card photos every
    // other utility page opens on would answer a different question than
    // the one someone searching "convert recipe to PDF" asked.
    heroImage: "convert-to-pdf",
    heroFrame: "none",
    title: "Convert a Recipe to PDF for Free | RecipePrinter",
    description:
      "Convert recipes from websites, photos, screenshots or pasted text into clean, printable PDFs. Save and print your recipes for free.",
    h1: "Convert a recipe to PDF",
    lede:
      "Turn a recipe from a website, photo, screenshot, or pasted text into a clean PDF you can save, share, or print.",
    howTo: [
      {
        name: "Add the recipe",
        text: "Paste a recipe link, upload a photo or screenshot, or paste the text. RecipePrinter pulls out the ingredients and steps.",
      },
      {
        name: "Choose the page format",
        text: "Use a full page for a traditional recipe PDF, or a 4×6 card with RecipePrinter Pro.",
      },
      {
        name: "Download the PDF",
        text: `${CARD_DOWNLOAD_STEP_SENTENCE}. No plugin, nothing to install.`,
      },
      {
        name: "Keep, share, or print it",
        text: "Save the PDF on your phone or computer, send it to someone, or print it whenever you need it.",
      },
    ],
    featureSections: [
      {
        heading: "Save the recipe, not the whole webpage",
        proof: "before-after",
        body:
          "Saving a recipe directly from a website can turn the entire article, ads and all, into a long PDF. RecipePrinter pulls out the recipe first, so the PDF contains the ingredients and instructions you wanted to keep.",
      },
      {
        heading: "A PDF you can search, not just a picture",
        image: "pdf-search",
        body:
          "A screenshot is just a picture. A RecipePrinter PDF contains real text, so you can search for an ingredient, copy an amount, zoom in without losing clarity, and print it cleanly later.",
      },
    ],
    cookbookPitchHeading: "Gather your favorites into a cookbook",
    cookbookPitchBody:
      `If you want to combine many recipes into something more permanent, you can also put them in a cookbook: sort them into chapters and choose a cover, and RecipePrinter builds the table of contents. RecipePrinter Studio, the full cookbook designer, lets you finish it and download it ready to print.`,
    faqHeading: "Recipe PDF questions",
    faqs: [
      {
        question: "Where is the PDF download button?",
        answer:
          `${CARD_DOWNLOAD_STEP_SENTENCE}. The file downloads to your phone or computer. ${CARD_IMAGE_FORMATS_PHRASE} are there too if you'd rather have a picture.`,
      },
      {
        question: "Can I save several recipes in one PDF?",
        answer:
          `Yes, with RecipePrinter Pro. Add several recipes and download them together as one PDF. A single full-page recipe downloads free.`,
      },
      {
        question: "Can I make a PDF from a photo or screenshot?",
        answer:
          "Yes. Upload a screenshot, cookbook page, handwritten recipe, or photo of an old recipe card. RecipePrinter reads the recipe from the image and turns it into editable text before you save it as a PDF.",
      },
      {
        question: "Can I clean up and reprint a recipe I already have as a PDF?",
        answer:
          "Yes. Upload the PDF or paste its link, and RecipePrinter turns the recipe into text you can edit. Look it over, make any changes, then print it or save it as a new PDF.",
      },
      {
        question: "Can I use the recipe PDF offline?",
        answer:
          "Yes. Once you save the PDF, it lives on your device like any other file and can be opened without an internet connection.",
      },
    ],
    links: [
      { href: "/print-recipe-from-website", label: "Print from a website" },
      { href: "/print-recipe-without-ads", label: "Print without ads" },
      { href: "/recipe-card-printer", label: "Make recipe cards" },
      { href: "/canva-recipe-card-alternative", label: "Canva alternative for recipe cards" },
      { href: "/just-the-recipe-alternative", label: "Just the Recipe alternative" },
    ],
  },
  {
    slug: "recipe-card-printer",
    opensAs: ["card"],
    copyReviewed: "2026-09-09",
    primaryKeyword: "printable recipe card generator",
    secondaryKeywords: [
      "recipe card maker",
      "recipe card builder",
      "recipe card creator",
      "recipe card template",
      "printable recipe cards",
      "make recipe cards",
      "recipe card printer",
      "printable recipe cards 4x6",
      "print recipes on index cards",
    ],
    cookbookPitch: true,
    shortLabel: "Recipe cards",
    pickerGroup: "output",
    intent: "Utility SEO",
    // A 4×6 card on its own, already 4:3, so the hero shows it uncropped.
    heroImage: "caprese-card-board",
    initialImportMode: "url",
    importSubmitLabel: "Make recipe card",
    title: "4×6 Recipe Card Printer | RecipePrinter",
    description:
      "Turn recipes from websites, photos and screenshots into printable 4×6 recipe cards. Choose a design and create a matching collection for your recipe box.",
    h1: "Recipe Card Printer",
    anchor: "Recipe card printer",
    lede:
      "Turn your favorite recipes into matching 4×6 printable recipe cards. Import recipes from websites, photos, screenshots or text and choose a design that feels like yours.",
    ledeAfter: "Preview your recipe cards for free. Print them with RecipePrinter Pro.",
    cookbookPitchBody:
      "When your recipe card collection grows into something bigger, RecipePrinter can turn it into a cookbook. Organize recipes into chapters, create a cover and table of contents, rearrange pages, then download it to print at home or have it printed professionally.",
    examplesSubtitle: "Real 4×6 recipe cards, each in a different design.",
    faqHeading: "Recipe card printing questions",
    howToHeading: "How to print recipe cards",
    howTo: [
      {
        name: "Add your recipe",
        text: "Paste a recipe link, upload a photo, or paste the text. RecipePrinter pulls the ingredients and steps into a clean format.",
      },
      {
        name: "Choose 4×6 recipe cards",
        text: `Switch from a full page to the 4×6 card size. Preview the finished card for free, and print it with RecipePrinter Pro (${PRO_PRICE_SENTENCE}).`,
      },
      {
        name: "Pick a design",
        text: "Choose a theme for the type, borders, and photo layout. Pro includes every premium theme.",
      },
      {
        name: "Print and keep it",
        text: "Print directly on 4×6 card stock or use cut lines to trim a letter-size sheet, then add the finished card to your recipe box.",
      },
    ],
    featureSections: [
      {
        heading: "Perfectly sized for your recipe box",
        image: "card-in-box",
        body:
          "A 4×6 card is the size a standard recipe box takes, so what comes off your printer drops straight into the box or an index-card binder. Cut lines give you a trim guide when you print on card stock, and the type stays large enough to read from across the counter.",
      },
      {
        heading: "Make your recipe cards your own",
        image: "multi-themes",
        body:
          "Choose from a collection of recipe card designs and customize the fonts, colors and layout. Print your recipes individually or build a matching collection.",
        links: [{ phrase: "build a matching collection", href: "/print-multiple-recipes" }],
      },
    ],
    // Three 4×6 cards in three different themes, all real prints.
    examples: ["hot-honey", "quilt-noodles", "pb-blossoms"],
    faqs: [
      {
        question: "Can I turn an online recipe into a recipe card?",
        answer:
          "Yes. Paste the recipe link and RecipePrinter pulls out the ingredients and instructions, removes the surrounding page clutter, and formats it as a printable recipe card.",
      },
      {
        question: "What should I print recipe cards on?",
        answer:
          "Card stock works best, since it holds up well in the kitchen. If your printer takes 4×6 cards, you can print on them directly. Otherwise, print on a letter sheet and trim the card out; turning on cut lines adds a dashed guide to follow.",
      },
      {
        question: "What happens when a recipe is too long for one card?",
        answer:
          "The rest prints on the back of the same card instead of being cut short. Two-sided is on by default, so set your printer to print both sides flipped on the long edge and the front and back will line up.",
      },
      {
        question: "Can I fix a recipe before it prints?",
        answer:
          "Yes. The title, the ingredients, and the steps are editable right on the card, so you can correct an amount, drop a step you don't need, or reword a line before anything reaches the printer.",
      },
      {
        question: "Can I print a whole stack at once?",
        answer:
          "Yes, with RecipePrinter Pro. Add as many recipes as you like and print them in one job. The card size and the theme apply to every recipe waiting to print, so what comes out of the printer matches.",
      },
    ],
    links: [
      { href: "/print-recipe-from-website", label: "Print from a website" },
      { href: "/print-recipe-without-ads", label: "Print without ads" },
      { href: "/recipe-binder", label: "Make a recipe binder" },
      { href: "/canva-recipe-card-alternative", label: "Canva alternative for recipe cards" },
    ],
  },
  {
    slug: "print-multiple-recipes",
    opensAs: ["page"],
    copyReviewed: "2026-10-05",
    primaryKeyword: "print multiple recipes",
    secondaryKeywords: [
      "print multiple recipes at once",
      "how to print multiple recipes",
      "bulk print recipes",
    ],
    shortLabel: "Several recipes at once",
    pickerGroup: "output",
    intent: "Utility SEO",
    initialImportMode: "url",
    importSubmitLabel: "Make it printable",
    heroImage: "card",
    cookbookPitch: true,
    title: "Print Multiple Recipes at Once | RecipePrinter",
    description:
      "Print multiple recipes together as matching 4×6 recipe cards or full pages. Combine recipes from different sources and download them as one PDF.",
    h1: "Print multiple recipes at once",
    lede:
      "Add recipes from websites, screenshots, photos, recipe apps and text. Print them all together as matching recipe cards or full pages, or download them as one PDF.",
    ledeAfter: "Print individual recipes for free or print them all together with Pro.",
    howToHeading: "How to print multiple recipes",
    howTo: [
      {
        name: "Make it printable",
        text: "Paste the link to a recipe. You can also upload a screenshot or photo of it, bring it in from a recipe app, or paste in the text. Look it over, then add the next one.",
      },
      {
        name: "Add the rest of your recipes",
        text: `Keep adding recipes, from any source. You'll need RecipePrinter Pro (${PRO_PRICE_SENTENCE}) to add a second recipe.`,
      },
      {
        name: "Choose how they print",
        text: "Choose full pages or 4×6 recipe cards, then pick a theme. The same size and style apply to every recipe you've added.",
      },
      {
        name: "Print or download them all",
        text: "Print them all together, or download them as one PDF to keep or print later.",
      },
    ],
    featureSections: [
      {
        heading: "Save trips to the printer",
        image: "multi-recipes",
        body:
          "Get all your recipes ready before you print. Whether you're filling a recipe box, organizing a binder or planning meals, you can print everything together instead of one recipe at a time.",
        links: [{ phrase: "planning meals", href: "/print-meal-plan-recipes" }],
      },
      {
        heading: "Bring recipes from different places",
        image: "sources",
        body:
          "Combine recipes from websites, social media, handwritten recipe cards and apps like Paprika. Choose a size and style once so all your printed recipes match.",
      },
    ],
    faqHeading: "Multiple recipe printing questions",
    faqs: [
      {
        question: "Can I print multiple recipes at once for free?",
        answer:
          `You can print recipes one at a time for free, as often as you like, with ${FREE_IMPORTS_PHRASE}. Printing several together is part of RecipePrinter Pro (${PRO_PRICE_SENTENCE}), which also includes unlimited imports.`,
      },
      {
        question: "Can I print recipes from different websites, screenshots, and recipe apps together?",
        answer:
          "Yes. Recipes in the same set can come from different websites, screenshots, photos, pasted text, Paprika, or CookPilot. RecipePrinter reformats them so they print together. Check each one before printing so the ingredients and steps are right.",
      },
      {
        question: "Will every recipe use the same size and theme, including 4×6 cards?",
        answer:
          "Yes. Choose full pages or 4×6 recipe cards and a theme, and RecipePrinter applies them to every recipe you've added, so the finished pages or cards match. If you want different sizes or themes, make a separate project for each set.",
      },
      {
        question: "Can I download them as one PDF?",
        answer:
          `Yes. Once the recipes are ready, ${CARD_DOWNLOAD_STEP} to get them all in one file to keep or print later.`,
      },
      {
        question: "Do I need to add all the recipes at once?",
        answer:
          "No. Start with one recipe and keep adding more. When it is ready, review the recipes, choose your layout, and print the entire set together.",
      },
    ],
    links: [
      { href: "/recipe-card-printer", label: "Make recipe cards" },
      { href: "/print-recipe-from-website", label: "Print a recipe from a website" },
      { href: "/family-recipe-book", label: "Build a family recipe book" },
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/print-meal-plan-recipes", label: "Print a week of dinners" },
      { href: "/canva-recipe-card-alternative", label: "Canva alternative for recipe cards" },
    ],
  },
  {
    slug: "print-recipe-from-photo",
    opensAs: ["page"],
    copyReviewed: "2026-10-02",
    primaryKeyword: "print a recipe from a photo",
    secondaryKeywords: [
      "print recipe from photo",
      "recipe photo to text",
      "convert recipe photo to text",
      "handwritten recipe to text",
      "digitize handwritten recipes",
      "recipe card from photo",
      "cookbook page to editable recipe",
    ],
    shortLabel: "A photo or screenshot",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "image",
    importPlaceholder: "Upload a recipe card, cookbook page, screenshot, or other recipe photo. If your recipe runs over a few, choose them all together.",
    // The template's default hero is a card captioned "Printed from a recipe
    // link", which is the one thing this page is not about.
    heroImage: "photo-recipe-card",
    heroImageAlt:
      "A printed Peanut Butter Blossoms recipe card lying on a vintage yellow spice chart.",
    cookbookPitch: true,
    cookbookPitchHeading: "Turn family recipe cards into a cookbook",
    cookbookPitchBody:
      "Once you’ve digitized the family recipes worth keeping, you can bring them together in a cookbook. Organize recipes into chapters, add a cover and table of contents, then download it as a PDF to print at home or at a print shop.",
    title: "Print a Recipe From a Photo | RecipePrinter",
    description:
      "Upload a photo, screenshot, handwritten recipe card, or cookbook page. RecipePrinter turns it into editable text you can print as a full page, or as a 4×6 card with Pro.",
    h1: "Print a recipe from a photo",
    anchor: "Print a recipe from a photo",
    lede:
      "Take a photo of a handwritten card or a cookbook page, or upload a screenshot, and RecipePrinter types the recipe up for you. No retyping, just a clean recipe ready to print as a full page, or as a 4×6 card with Pro.",
    howTo: [
      {
        name: "Photograph the recipe",
        text: "Take a clear photo of a handwritten recipe card, cookbook page, or printed recipe. A phone camera works well, so there’s no need to scan it first.",
      },
      {
        name: "Upload it",
        text: "Upload up to four photos for one recipe. When a recipe is written on both sides of a card or spans more than one cookbook page, choose all its photos together.",
      },
      {
        name: "Check the recipe",
        text: "RecipePrinter types the recipe up for you. Give it a quick read and change anything you like, from a measurement to a note of your own.",
      },
      {
        name: "Print or save it",
        text: "Print the finished recipe as a full page, or as a 4×6 recipe card with RecipePrinter Pro, or save it as a PDF to keep for later.",
      },
    ],
    featureSections: [
      {
        heading: "Keep the card, cook from a copy",
        body:
          "A handwritten recipe card holds more than the recipe: the handwriting, the notes in the margin, the marks from every time it was made. Digitize it from a photo and you get a typed copy to cook from, print again, and share with family, while the original stays safe in the recipe box.",
        afterBody: "Have a whole box of them? You can turn a box of handwritten cards into a cookbook.",
        links: [{ phrase: "turn a box of handwritten cards into a cookbook", href: "/handwritten-recipes-to-cookbook" }],
        image: "handwritten-to-printed",
      },
      {
        heading: "Make it yours before it prints",
        image: "inline-editing",
        body:
          "Once your recipe photo is typed up, every word is yours to change. Add the tip that was always said out loud but never written down, note how your family makes it, or double the batch, then print it as a full page, a 4×6 card with Pro, or a PDF.",
      },
    ],
    faqHeading: "Recipe photo questions",
    faqs: [
      {
        question: "Does it read handwritten recipes?",
        answer:
          "Yes. RecipePrinter reads handwritten recipe cards as well as printed recipes. A well-lit photo works best, and you can look the recipe over and change anything before printing.",
      },
      {
        question: "What if the recipe runs onto the back of the card?",
        answer:
          "Photograph both sides and upload them together. You can add up to four photos to one recipe, which also works for cookbook recipes that span multiple pages.",
      },
      {
        question: "Do I need to scan the recipe?",
        answer:
          "No. A clear photo from your phone is enough. Place the recipe flat, use good lighting, and make sure the handwriting or printed text is easy to see.",
      },
      {
        question: "Can I turn a photo into a printable recipe card?",
        answer:
          "Yes. Upload a photo of the recipe, check the ingredients and instructions, then print it as a full page, or as a 4×6 recipe card with RecipePrinter Pro.",
      },
      {
        question: "Can I turn a screenshot of a recipe into a printable recipe?",
        answer:
          "Yes. Upload a recipe screenshot just like a photo, and RecipePrinter types up the recipe so you can print it.",
        links: [{ href: "/print-recipe-from-screenshot", label: "Print a recipe from a screenshot" }],
      },
    ],
    links: [
      { href: "/handwritten-recipes-to-cookbook", label: "Turn scanned recipes into a cookbook" },
      { href: "/recipe-card-printer", label: "Recipe card printer" },
      { href: "/family-recipe-book", label: "Build a family recipe book" },
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/digitize-recipe-cards", label: "Digitize recipe cards" },
      { href: "/reciscan-alternative", label: "ReciScan alternative" },
    ],
  },
  {
    slug: "print-recipe-from-screenshot",
    opensAs: ["page"],
    copyReviewed: "2026-10-02",
    primaryKeyword: "print recipe from screenshot",
    secondaryKeywords: [
      "recipe screenshot to text",
      "convert recipe screenshot to text",
      "turn screenshot into recipe",
      "printable recipe from screenshot",
      "recipe screenshot printer",
      "turn recipe screenshot into recipe card",
      "save recipe screenshot as PDF",
    ],
    shortLabel: "A recipe screenshot",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "image",
    importFieldLabel: "Recipe screenshots",
    importUploadTitle: "Choose or drop screenshots",
    importPlaceholder: "Upload a screenshot that shows the recipe's ingredients and instructions. If it runs over a few, choose them all together.",
    importPhotoSubmitLabel: "Make it printable",
    cookbookPitch: true,
    cookbookPitchHeading: "Turn your saved recipes into a cookbook",
    cookbookPitchBody:
      "Give the recipes you've been saving in your camera roll a place of their own. Import your screenshots, organize your recipes and turn them into a cookbook you can preview for free.",
    cookbookPitchLink: { phrase: "turn them into a cookbook", href: "/cookbook-maker" },
    heroImage: "screenshot-to-card",
    title: "Print a Recipe from a Screenshot for Free | RecipePrinter",
    description:
      "Turn recipe screenshots from social media, messages and websites into clean, editable recipes. Print your recipes or save them as PDFs for free.",
    h1: "Print a recipe from a screenshot",
    lede:
      "Turn recipe screenshots from social media, messages, apps or websites into clean, editable recipes. Print them or save them as a PDF for free.",
    howToHeading: "How to print a recipe from a screenshot",
    howTo: [
      {
        name: "Screenshot the recipe",
        text: "Grab a screenshot of the ingredients and steps. If the recipe runs across a few screens, take one of each part.",
      },
      {
        name: "Upload your screenshots",
        text: "Add them to RecipePrinter, up to four screenshots for one recipe.",
      },
      {
        name: "Look it over",
        text: "RecipePrinter types the recipe up for you. Give it a quick read and change anything you like, from a measurement to a note of your own.",
      },
      {
        name: "Print or save it",
        text: "Print it on a full page, or as a 4×6 recipe card with RecipePrinter Pro. You can also save it as a PDF.",
      },
    ],
    featureSections: [
      {
        heading: "Turn saved screenshots into printable recipes",
        image: "counter-card",
        body:
          "Recipe screenshots pile up and get lost between photos of everything else. Print the ones you make and keep them right where you cook, so there's no unlocking your phone with flour on your hands.",
      },
      {
        heading: "Keep the recipes that never had a link",
        image: "text-message-recipe",
        body:
          "The recipe a friend texted you, the one posted in a private group, the one buried in an app: they are easy to lose and hard to find again. A screenshot is all it takes to give them a permanent place in your recipe box or binder.",
      },
    ],
    faqHeading: "Recipe screenshot questions",
    faqs: [
      {
        question: "What if the recipe takes more than one screenshot?",
        answer:
          "No problem. Upload all of them together, up to four, and RecipePrinter puts them back together as one recipe.",
      },
      {
        question: "Can I print a recipe from a private post or message?",
        answer:
          "Yes. If you can screenshot it, you can print it. RecipePrinter works from the screenshot itself, so a private group, a text from a friend, or a recipe inside an app all work.",
      },
      {
        question: "Can I change the recipe before I print it?",
        answer:
          "Yes. The title, ingredients, amounts, and instructions are all editable, so you can make it read the way you cook it before you print or save it.",
      },
      {
        question: "Can I print a recipe screenshot from my phone?",
        answer:
          "Yes. Open RecipePrinter in your phone browser, upload the recipe screenshot, review the ingredients and instructions, then print it or save it as a PDF.",
      },
      {
        question: "Can I turn a recipe screenshot into a recipe card?",
        answer:
          "Yes. Upload the screenshot, review the recipe, then choose a 4×6 recipe card layout with RecipePrinter Pro.",
      },
    ],
    links: [
      { href: "/handwritten-recipes-to-cookbook", label: "Turn handwritten recipes into a cookbook" },
      { href: "/print-recipe-from-photo", label: "Print a recipe from a photo" },
      { href: "/recipe-card-printer", label: "Make a 4×6 recipe card" },
      { href: "/print-instagram-recipes", label: "Print Instagram recipes" },
      { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
      { href: "/print-facebook-recipes", label: "Print Facebook recipes" },
    ],
  },
  {
    slug: "print-pinterest-recipes",
    opensAs: ["page"],
    importFieldLabel: "Pinterest link",
    importPlaceholder: "Paste Pinterest link",
    copyReviewed: "2026-09-07",
    primaryKeyword: "print Pinterest recipes",
    secondaryKeywords: [
      "print recipe from Pinterest",
      "Pinterest recipe printer",
      "organize recipes from Pinterest",
      "save Pinterest recipes",
      "how to print Pinterest recipes from iPhone",
      "print Pinterest recipes without ads",
    ],
    cookbookPitch: true,
    cookbookPitchHeading: "Turn your Pinterest recipes into a cookbook",
    shortLabel: "Pinterest",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "url",
    title: "Print Recipes from Pinterest for Free | RecipePrinter",
    description:
      "Paste a Pinterest recipe link and automatically turn it into a printable recipe page or PDF. No account required.",
    h1: "Print recipes from Pinterest",
    // Links to this page keep the words they've always used.
    anchor: "Print Pinterest recipes",
    lede:
      "Paste a Pinterest recipe link and RecipePrinter automatically imports the ingredients and steps into a clean, printable page. Print recipes for free.",
    howToHeading: "How to print recipes from Pinterest",
    howTo: [
      {
        name: "Copy the pin's link",
        text: "Open the pin, tap Share, and choose Copy link. That's the pin's own link, and it's the only one you need.",
      },
      {
        name: "Paste it in",
        text: "Paste the link into the box above. When the pin links out to a recipe, RecipePrinter follows it and reads the recipe from there.",
      },
      {
        name: "Pick a card or a page",
        text: "A full page for long bakes, or a 4×6 card for the recipe box with Pro. Edit any line, and keep or drop the photo.",
      },
      {
        name: "Print it or save it as a PDF",
        text: `Send it to your printer, or ${CARD_DOWNLOAD_STEP} to keep a copy on your phone.`,
      },
    ],
    featureSections: [
      {
        heading: "Print recipes without the ads",
        proof: "before-after",
        body:
          "Most pins lead to a long recipe post, with ads, stories and comments around the part you need. RecipePrinter keeps just the recipe: the ingredients, steps, times and servings.",
      },
      {
        heading: "Import recipes directly from Pinterest pins",
        image: "pinterest-import",
        body:
          "Paste the pin's link and RecipePrinter finds the recipe for you. It follows the pin to the recipe page when there's one, reads the description when there isn't, and reads the pin's own image when that's all there is.",
      },
      {
        heading: "Print your favorite recipes together",
        image: "card",
        body:
          "Add the pins you keep coming back to and pick one theme for all of them. RecipePrinter Pro prints them together as matching full pages or 4×6 cards, ready for a recipe box, a binder or a folder by the stove.",
      },
    ],
    faqHeading: "Pinterest recipe printing questions",
    faqs: [
      {
        question: "How do I print Pinterest recipes from an iPhone?",
        answer:
          `Open the pin in the Pinterest app, tap Share, and choose Copy link. Paste that into RecipePrinter in your phone browser and set the card up there, then print to a wireless printer, or ${CARD_DOWNLOAD_STEP} and print it from a computer later.`,
      },
      {
        question: "Do I have to connect my Pinterest account?",
        answer:
          "No. RecipePrinter never asks for access to your account or your boards. It works from a link you paste, a screenshot you upload, or text you copy across, so nothing is connected and nothing is synced.",
      },
      {
        // Deliberately not "what if the pin has no link", which is the feature
        // row above word for word. The durable-copy argument is the different
        // point, and dead pins are the version of it Pinterest visitors have
        // already run into.
        question: "Why are so many of my older pins dead links?",
        answer:
          "Blogs move, close, or get reorganized, and the pin keeps its photograph long after the recipe behind it is gone. A printed card doesn't depend on any of that. Once it's in the box, it stays whatever happens to the site it came from.",
      },
      {
        question: "Can I print a whole board at once?",
        answer:
          "You add the pins one at a time, and then print them together as a single job with RecipePrinter Pro. So it's not one paste, but it is one trip to the printer instead of fifteen, and the card size and theme apply to every recipe waiting to print.",
      },
      {
        question: "Will the printed card still show where the recipe came from?",
        answer:
          "Yes. The original link prints on the card, so the recipe stays credited to the person who made it and is easy to find again. It's the recipe page's link when the pin leads to one, and the pin's own when it doesn't.",
      },
    ],
    links: [
      { href: "/print-instagram-recipes", label: "Print Instagram recipes" },
      { href: "/print-facebook-recipes", label: "Print Facebook recipes" },
      { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
      { href: "/print-social-media-recipes", label: "Print recipes from social media" },
    ],
  },
  {
    slug: "print-instagram-recipes",
    opensAs: ["page"],
    importFieldLabel: "Instagram link",
    importPlaceholder: "Paste Instagram link",
    copyReviewed: "2026-09-09",
    primaryKeyword: "print Instagram recipes",
    secondaryKeywords: [
      "print recipe from Instagram",
      "Instagram recipe printer",
      "save Instagram recipes",
      "print recipe from social media",
      "print recipe from Instagram Reels",
      "how to print recipes from Instagram Reels",
    ],
    shortLabel: "Instagram",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "url",
    title: "Free Instagram Recipe Printer",
    description:
      "Paste an Instagram post or Reel link and turn the recipe in the caption into a clean printable page or PDF. Free, and no account needed.",
    h1: "Print Instagram recipes",
    lede:
      "Instagram recipes are quick to save and hard to cook from. Paste the post's link and RecipePrinter turns it into a card you can put on the counter.",
    howTo: [
      {
        name: "Copy the post's link",
        text: "Open the post or the Reel, tap Share, and choose Copy link. It works the same for a single photo, a carousel, or a Reel.",
      },
      {
        name: "Paste it in",
        text: "Paste the link into the box above. RecipePrinter opens the post and reads the recipe out of the caption.",
      },
      {
        name: "Choose a card or a page",
        text: "A full page if the caption runs long, or a 4×6 card for the recipe box with Pro. Edit any line before it prints.",
      },
      {
        name: "Print it or save it as a PDF",
        text: `Send it to a printer, or ${CARD_DOWNLOAD_STEP} so it's on your phone the next time you make it.`,
      },
    ],
    featureSections: [
      {
        heading: "From Instagram Reels to printable recipes",
        image: "instagram",
        body:
          "Thirty seconds of a Reel tells you whether you want to eat it, which is what it's there for. Cooking is a different job: the caption folds behind a more link, and you lose your place every time you put the phone down. RecipePrinter reads that caption and sets it out as ingredients with their amounts and numbered steps, on one sheet that stays where you left it.",
      },
      {
        heading: "Print the saved recipes you make most",
        image: "card-in-box",
        body:
          "Forty saved posts look much the same at a glance: a grid of good-looking dinners with nothing to say which one you loved. Printing makes you choose, and that is the useful part. What comes off the printer is the short list, and it goes where you cook, in a recipe box, a binder, or a folder by the stove.",
      },
      {
        heading: "The card outlasts the post",
        image: "counter-card",
        body:
          "Accounts go private, posts come down, and creators clear out old work, and none of that comes with any warning. A card that's already off the printer doesn't depend on the post it came from, or on you being able to find it again.",
      },
    ],
    faqHeading: "Instagram recipe printing questions",
    faqs: [
      {
        question: "Can I print a recipe from an Instagram Reel?",
        answer:
          "Yes. Copy the Reel's link and paste it in, and RecipePrinter reads the recipe out of the caption.",
      },
      {
        question: "Do I have to connect my Instagram account?",
        answer:
          "No. RecipePrinter never asks for access to your account, your saved posts, or who you follow. It works from a link you paste, so nothing is connected and nothing is synced.",
      },
      {
        question: "Will the card credit the creator?",
        answer:
          "Yes. The post's link prints on the card, so the person whose recipe it is stays attached to it and the Reel is easy to find again.",
      },
      {
        question: "Can I print several Instagram recipes at once?",
        answer:
          "Yes, with RecipePrinter Pro. Add them one at a time, then print them together as a single job. The card size and the theme apply to every recipe waiting to print, so a week of dinners comes out matching.",
      },
      {
        question: "Can I still get the recipe if the post is gone?",
        answer:
          "Not from the link. Once a post is down there's nothing left for RecipePrinter to read, so it's worth printing while it's there. If you'd rather not print straight away, save the PDF and the recipe is yours either way.",
      },
    ],
    links: [
      { href: "/print-pinterest-recipes", label: "Print Pinterest recipes" },
      { href: "/print-facebook-recipes", label: "Print Facebook recipes" },
      { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
      { href: "/print-social-media-recipes", label: "Print recipes from social media" },
    ],
  },
  {
    slug: "print-facebook-recipes",
    opensAs: ["page"],
    importFieldLabel: "Facebook link",
    importPlaceholder: "Paste Facebook link",
    heroImage: "buffalo-chicken",
    copyReviewed: "2026-09-16",
    primaryKeyword: "print recipe from Facebook",
    secondaryKeywords: [
      "print recipes from Facebook",
      "how to print recipes from Facebook Reels",
      "print Facebook recipe on iPhone",
      "can you print recipes from Facebook",
    ],
    shortLabel: "Facebook",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "url",
    title: "How to Print a Facebook Recipe Without the Comments",
    description:
      "Facebook prints the whole feed, comments and all. Paste the post or Reel link instead and you get just the recipe on a clean page, free.",
    h1: "How to print a recipe from Facebook",
    // Other pages link here as "Print Facebook recipes" (their own `links`),
    // so the long h1 does not become anchor text by default.
    anchor: "Print recipes from Facebook",
    lede:
      "Paste a Facebook post or Reel link and RecipePrinter turns the recipe into a clean page, or a 4×6 card with Pro. It can read from the post, a linked recipe, or the image itself.",
    // Not the h1 again: the page title already asks the question.
    howToHeading: "From Facebook post to printed page",
    howTo: [
      {
        name: "Copy the post or Reel link",
        text: "Open the post or Reel, tap Share, then Copy link.",
      },
      {
        name: "Paste it into RecipePrinter",
        text: "Paste the Facebook link into RecipePrinter. It looks in the post and any recipe link attached to it.",
      },
      {
        name: "Check the recipe",
        text: "It pulls out the ingredients and steps, even from a photo. Fix anything you want before you print.",
      },
      {
        name: "Print it your way",
        text: "Print a full page free or save it as a PDF. RecipePrinter Pro adds 4×6 cards and printing several at once.",
      },
    ],
    featureSections: [
      {
        heading: "The recipe isn’t always in the same place",
        image: "steps",
        body:
          "Some Facebook recipes are typed into the caption. Others link to a recipe site, and some put the ingredients and directions right in the photo. Whether the recipe is in the caption, behind a link, or written into the image, RecipePrinter pulls it into the same clean format.",
      },
      {
        heading: "Keep the good ones from getting lost in the feed",
        image: "counter-card",
        body:
          "A good recipe shared in a group can be hard to find again a few weeks later. Once you print it or save it as a PDF, you no longer have to remember who posted it or how far back in the group it lives. It goes in a recipe box, a binder, or one day a family cookbook.",
      },
      {
        heading: "Private post? You still have options",
        image: "paste-in-app",
        body:
          "RecipePrinter may not be able to open a Facebook post that only group members can see. In that case, copy and paste the recipe text instead, or upload a screenshot of the recipe. You still end up with the same clean printable format.",
      },
    ],
    otherWays: {
      heading: "Other ways to print a Facebook recipe",
      intro: "Depending on where the recipe is in the post, one of these may work for you too.",
      items: [
        "If the post links to a recipe site, open it and use that site’s print button.",
        "If the recipe is in the caption, open the post on its own page (click the timestamp) and print that.",
        "If it’s in a photo, save the image and print it.",
      ],
    },
    faqHeading: "Facebook recipe printing questions",
    faqs: [
      {
        question: "Can I print recipes from Facebook Reels?",
        answer:
          "Yes. Paste the Reel link into RecipePrinter. It reads the recipe from the caption, the creator's own comment, a recipe site the post links to, or text in the post's photo.",
      },
      {
        question: "What if the recipe is only shown in a photo?",
        answer:
          "RecipePrinter can fall back to reading the recipe from the image when the ingredients or directions are not available as normal post text.",
      },
      {
        question: "What about recipes posted in private Facebook groups?",
        answer:
          "Private posts may not be accessible from the link alone. Copy and paste the recipe text or upload a screenshot instead.",
      },
      {
        question: "Do I need to connect my Facebook account?",
        answer:
          "No. RecipePrinter does not need access to your Facebook account, groups, or saved posts. You provide the post link, text, or image you want to use.",
      },
      {
        question: "Can I print a Facebook recipe from my phone?",
        answer:
          "Yes. Copy the Facebook post link, open RecipePrinter in your browser, paste it in, and then print or save the finished recipe as a PDF.",
      },
    ],
    links: [
      { href: "/print-instagram-recipes", label: "Print Instagram recipes" },
      { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
      { href: "/print-youtube-recipes", label: "Print YouTube recipes" },
      { href: "/print-social-media-recipes", label: "Print recipes from social media" },
    ],
  },
  {
    slug: "print-tiktok-recipes",
    opensAs: ["page"],
    importFieldLabel: "TikTok link",
    importPlaceholder: "Paste TikTok link",
    heroImage: "crunchwrap",
    heroImageAlt:
      "A printed Crunchwrap Supreme recipe card beside the finished crunchwrap.",
    copyReviewed: "2026-10-02",
    primaryKeyword: "print TikTok recipes",
    secondaryKeywords: [
      "print recipe from TikTok",
      "TikTok recipe printer",
      "TikTok recipe to text",
      "TikTok recipe to printable recipe",
      "TikTok recipe to PDF",
      "TikTok recipe card",
      "recipe from TikTok video",
      "save TikTok recipes",
    ],
    shortLabel: "TikTok",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "url",
    title: "Print Recipes from TikTok for Free | RecipePrinter",
    description:
      "Turn TikTok recipe links into printable recipe pages and PDFs. Keep your favorite recipes without having to replay cooking videos.",
    h1: "Print recipes from TikTok",
    anchor: "Print TikTok recipes",
    lede:
      "Turn your saved TikTok recipes into printable recipes. Paste a video link, review the ingredients and instructions, then print your recipe or save it as a PDF for free.",
    howToHeading: "How to print a recipe from TikTok",
    howTo: [
      {
        name: "Copy the TikTok link",
        text: "Open the TikTok recipe, tap Share, then choose Copy link. That link is all you need to get started.",
      },
      {
        name: "Paste it into RecipePrinter",
        text: "Paste the TikTok link into RecipePrinter. It checks the caption first, then what the creator says and any text added on screen in TikTok.",
      },
      {
        name: "Review the recipe",
        text: "RecipePrinter lays out the ingredients and instructions it finds. Check them over and change or add anything you want. Every word is editable.",
      },
      {
        name: "Print it your way",
        text: "Print it on a full page, or as a 4×6 recipe card with RecipePrinter Pro. You can also save it as a PDF.",
      },
    ],
    featureSections: [
      {
        heading: "Cook without replaying TikTok videos",
        image: "counter-card",
        imageAlt:
          "A printed Buffalo Chicken Bake recipe card on a kitchen counter beside its ingredients.",
        body:
          "TikTok is great for seeing how a recipe comes together, but replaying a video every time you need an ingredient amount or step gets old quickly. RecipePrinter turns the recipe it can read from the video into an editable version you can keep in front of you while you cook.",
      },
      {
        heading: "Find the recipe beyond the TikTok caption",
        image: "tiktok-import",
        imageAlt:
          "A TikTok recipe imported into RecipePrinter with editable ingredients and instructions.",
        body:
          "Some creators put the full recipe in the caption, while others explain it aloud or show ingredients and amounts on screen. RecipePrinter reads the caption first, then what the creator says and any text added on screen in TikTok.",
      },
      {
        heading: "Keep your favorite TikTok recipes",
        image: "card-in-box",
        imageAlt: "A printed Basil Pesto recipe card filed in a tabbed recipe box.",
        body:
          "Saving a TikTok recipe takes one tap. Finding the exact video again months later can be much harder. Print the recipes you want to keep so they have a permanent place in your recipe box, binder, or cookbook.",
      },
      {
        heading: "Review and edit before printing",
        image: "inline-editing",
        imageAlt: "An imported recipe open for editing before it is printed.",
        body:
          "RecipePrinter reads the caption, what the creator says, and text added on screen in TikTok, and pulls whatever the video has into one recipe. Look it over before you print and add anything the creator left out.",
        afterBody: "Having trouble importing a TikTok recipe? Upload screenshots of the ingredients and instructions instead.",
        links: [{ phrase: "Upload screenshots", href: "/print-recipe-from-screenshot" }],
      },
    ],
    faqHeading: "TikTok recipe printing questions",
    faqs: [
      {
        question: "Can I print a recipe from a TikTok video?",
        answer:
          "Yes. Paste the TikTok link and RecipePrinter looks for the recipe in the caption, what the creator says, and text added on screen in TikTok. Review the ingredients and instructions before printing.",
      },
      {
        question: "Can RecipePrinter read ingredients spoken in a TikTok video?",
        answer:
          "Yes, when the video has captions. RecipePrinter reads what the creator says and turns it into ingredients and steps you can check before you print.",
      },
      {
        question: "Can RecipePrinter read recipe text shown on the TikTok video?",
        answer:
          "Yes, when it's added with TikTok's own text tool, it comes in with the rest of the recipe. If a line is missing, a screenshot of that moment fills the gap.",
      },
      {
        question: "What happens if the TikTok recipe is deleted later?",
        answer:
          "Once you have printed the recipe or saved it as a PDF, your copy no longer depends on the original TikTok video staying online.",
      },
      {
        question: "Can I save a TikTok recipe as a PDF?",
        answer:
          `Yes. Once the recipe is ready, ${CARD_DOWNLOAD_STEP}.`,
        answerEmphasis: "choose PDF",
      },
      {
        question: "Do I need a TikTok account to use RecipePrinter?",
        answer:
          "No. RecipePrinter works from the TikTok link you provide. You do not need to connect or sign in to a TikTok account.",
      },
      {
        question: "Can I turn a TikTok recipe into a 4×6 recipe card?",
        answer:
          "Yes. Paste the TikTok link, review the recipe, then choose a 4×6 recipe card layout with RecipePrinter Pro.",
      },
    ],
    links: [
      { href: "/recipe-card-printer", label: "Make a 4×6 recipe card" },
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/family-recipe-book", label: "Build a family recipe book" },
      { href: "/print-instagram-recipes", label: "Print Instagram recipes" },
      { href: "/print-youtube-recipes", label: "Print YouTube recipes" },
      { href: "/print-pinterest-recipes", label: "Print Pinterest recipes" },
      { href: "/print-social-media-recipes", label: "Print recipes from social media" },
    ],
  },
  {
    slug: "print-paprika-recipes",
    opensAs: ["page"],
    copyReviewed: "2026-10-02",

    primaryKeyword: "print Paprika recipes",
    secondaryKeywords: [
      "print recipe from Paprika",
      "Paprika recipe printer",
      "print Paprika recipe cards",
      "print entire Paprika library",
      "Paprika recipe export",
      ".paprikarecipes file",
      "export Paprika recipes",
      "Paprika recipes to PDF",
    ],
    shortLabel: "Paprika",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "apps",
    importPrimarySource: "paprika",
    // Both sizes in one matching theme: the page that's free and the card.
    heroImage: "pizza-page-and-card",
    title: "Print Recipes from Paprika | RecipePrinter",
    description:
      "Open your Paprika export and print your favorite recipes as full pages or matching 4×6 recipe cards. Print individual recipes for free.",
    h1: "Print recipes from Paprika",
    anchor: "Print Paprika recipes",
    lede:
      "Open your Paprika export and choose which recipes to print. Print individual recipes for free or print your entire collection as matching pages or recipe cards with RecipePrinter Pro.",
    ledeAfter: "Want them all in one book? Make a cookbook from your Paprika recipes.",
    ledeLinks: [{ phrase: "Make a cookbook from your Paprika recipes", href: "/paprika-to-cookbook" }],
    howToHeading: "How to print recipes from Paprika",
    howTo: [
      {
        name: "Export from Paprika",
        text: PAPRIKA_EXPORT_SENTENCE,
      },
      {
        name: "Open the export in RecipePrinter",
        text: "Drop the .paprikarecipes file, or the folder an HTML export makes, into RecipePrinter. It's read in your browser, never uploaded.",
      },
      {
        name: "Choose recipes",
        text: "Browse the recipes in the export and pick the ones you want. You don't have to print the whole library.",
      },
      {
        name: "Print pages or cards",
        text: "Print each recipe free as a full page or PDF. 4×6 cards and printing several at once are part of RecipePrinter Pro.",
      },
    ],
    featureSections: [
      {
        heading: "Import your entire Paprika recipe library",
        image: "paprika-import",
        body:
          "Open your export and your whole Paprika collection is there, ready to choose from. Each recipe keeps its photo, ingredients, instructions, times, servings, source, categories and notes, so you don't have to rebuild anything by hand.",
      },
      {
        heading: "Print your entire Paprika recipe collection",
        image: "spiral-and-binder",
        body:
          "Choose a theme once and every recipe matches, from a few weeknight favorites to everything you've saved. With RecipePrinter Pro you can print them together, as full pages for a recipe binder or 4×6 cards for your recipe box.",
        afterBody: "Prefer a bound book? Make a cookbook from your Paprika recipes.",
        links: [
          { phrase: "recipe binder", href: "/recipe-binder" },
          { phrase: "4×6 cards", href: "/recipe-card-printer" },
          { phrase: "Make a cookbook from your Paprika recipes", href: "/paprika-to-cookbook" },
        ],
      },
    ],
    faqHeading: "Questions about printing recipes from Paprika",
    faqs: [
      {
        question: "What file does Paprika export?",
        answer:
          "Paprika exports in two formats: a .paprikarecipes file, or HTML, which saves a folder with a page for each recipe. RecipePrinter opens either one, so you can browse and print the recipes inside.",
      },
      {
        question: "Does my Paprika library get uploaded?",
        answer:
          "No. RecipePrinter reads the Paprika export in your browser on your device, so the file doesn't need to be uploaded to a server.",
      },
      {
        question: "Can I print my entire Paprika recipe library?",
        answer:
          "Yes. You can open a Paprika library export and work with all of the recipes it contains. RecipePrinter Pro lets you print several recipes at once, or you can choose only the recipes you want.",
      },
      {
        question: "What recipe details come over from Paprika?",
        answer:
          "Everything you cook from: the title, photo, ingredients, instructions, prep, cook and total time, servings, source, categories, and your notes. Ratings, difficulty and nutrition stay in Paprika.",
      },
      {
        question: "Can I print Paprika recipes as 4×6 recipe cards?",
        answer:
          "Yes. Open your Paprika export, choose the recipe you want, then use RecipePrinter Pro to print it as a 4×6 recipe card.",
      },
      {
        question: "Can I save Paprika recipes as PDFs?",
        answer:
          `Yes. Open the recipe in RecipePrinter, then ${CARD_DOWNLOAD_STEP}.`,
      },
    ],
    links: [
      { href: "/organize-recipes", label: "Organize recipes" },
      { href: "/recipe-card-printer", label: "Make printable recipe cards" },
      { href: "/recipe-binder", label: "Make a recipe binder" },
      { href: "/paprika-to-cookbook", label: "Make a cookbook from Paprika recipes" },
      { href: "/family-recipe-book", label: "Build a family cookbook" },
    ],
  },
  {
    slug: "print-youtube-recipes",
    opensAs: ["page"],
    importFieldLabel: "YouTube link",
    importPlaceholder: "Paste YouTube link",
    heroImage: "souvlaki",
    copyReviewed: "2026-10-02",
    primaryKeyword: "print recipe from YouTube",
    secondaryKeywords: [
      "print YouTube recipes",
      "YouTube recipe printer",
      "YouTube recipe to text",
      "YouTube recipe to printable recipe",
      "print recipe from YouTube video",
      "recipe from YouTube transcript",
      "print recipe from YouTube Short",
      "YouTube recipe to PDF",
      "YouTube recipe card",
    ],
    shortLabel: "YouTube",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "url",
    title: "Print Recipes from YouTube for Free | RecipePrinter",
    description:
      "Turn YouTube recipe links into printable recipe pages and PDFs. Save the ingredients and instructions so you can cook without replaying the video.",
    h1: "Print a recipe from YouTube",
    lede:
      "Paste a YouTube recipe link and turn the ingredients and instructions into a printable recipe. Print it or save it as a PDF for free.",
    howToHeading: "How to print a recipe from YouTube",
    howTo: [
      {
        name: "Copy the YouTube video link",
        text: "Open the YouTube recipe video, tap Share, and copy the link. You can also copy the video URL directly from your browser.",
      },
      {
        name: "Paste it into RecipePrinter",
        text: "Paste the YouTube link into RecipePrinter. It checks the video description and any recipe page it links to, then what the creator says in the video if more is needed.",
      },
      {
        name: "Review the recipe",
        text: "RecipePrinter lays out the ingredients and instructions it finds. Check them over and change or add anything you want. Every word is editable.",
      },
      {
        name: "Print it your way",
        text: "Print it on a full page, or as a 4×6 recipe card with RecipePrinter Pro. You can also save it as a PDF.",
      },
    ],
    featureSections: [
      {
        heading: "Turn cooking videos into written recipes",
        image: "youtube-import",
        body:
          "YouTube cooking videos are useful for seeing how a recipe is made, but the actual recipe may be spread across the description, a linked website, or only in what the creator says. RecipePrinter brings the ingredients and instructions into one editable recipe you can print.",
      },
      {
        heading: "Cook without replaying the video",
        image: "counter-card",
        body:
          "Cooking videos are great for watching a technique, but less convenient when you need to check an ingredient amount or step while cooking. A printed recipe keeps the ingredients and instructions in front of you without replaying or scrubbing through the video.",
        afterBody: "Saving more than one recipe? Print multiple recipes together as matching recipe cards or full pages.",
        links: [{ phrase: "Print multiple recipes together", href: "/print-multiple-recipes" }],
      },
      {
        heading: "Keep the original video linked",
        image: "pdf-search",
        body:
          "RecipePrinter keeps the original YouTube URL as the recipe source, so you can cook from the written recipe and return to the video whenever you want to watch a technique again.",
      },
      {
        heading: "Find recipes beyond the video description",
        image: "before-after",
        body:
          "Some creators write the full recipe in the YouTube description. Others link to a recipe on their website or explain the recipe in the video. RecipePrinter checks the description and the linked page first, then what's said in the video when needed.",
      },
    ],
    faqHeading: "YouTube recipe printing questions",
    faqs: [
      {
        question: "Can I print a recipe from a YouTube cooking video?",
        answer:
          "Yes. Paste the YouTube link and RecipePrinter looks for recipe information in the video description, a linked recipe page, and available captions. Review the recipe before printing.",
      },
      {
        question: "Can RecipePrinter use a recipe that is only explained in the video?",
        answer:
          "Yes, when the video has captions. RecipePrinter reads what the creator says and turns it into ingredients and steps you can check before you print.",
      },
      {
        question: "Can I print a recipe from a YouTube Short?",
        answer:
          "Yes. Paste the YouTube Short link the same way you would another video. RecipePrinter reads what's said in the Short when its description doesn't hold the whole recipe.",
      },
      {
        question: "Can RecipePrinter use a recipe linked in the YouTube description?",
        answer:
          "Yes. If the description links to a recipe page, RecipePrinter can use that written recipe to build the printable version.",
      },
      {
        question: "Can I save a YouTube recipe as a PDF?",
        answer:
          `Yes. Once the recipe is ready, ${CARD_DOWNLOAD_STEP}.`,
        answerEmphasis: "choose PDF",
      },
      {
        question: "Will the printed recipe link back to the YouTube video?",
        answer:
          "RecipePrinter keeps the original YouTube URL as the recipe source, so you can return to the video later when you want to watch a technique again.",
      },
      {
        question: "Can I turn a YouTube recipe into a 4×6 recipe card?",
        answer:
          "Yes. Paste the YouTube link, review the recipe, then choose a 4×6 recipe card layout with RecipePrinter Pro.",
      },
    ],
    links: [
      { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
      { href: "/print-facebook-recipes", label: "Print Facebook recipes" },
      { href: "/convert-recipe-to-pdf", label: "Convert recipe to PDF" },
      { href: "/recipe-card-printer", label: "Make a 4×6 recipe card" },
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/print-social-media-recipes", label: "Print recipes from social media" },
    ],
  },
  {
    slug: "print-social-media-recipes",
    opensAs: ["page"],
    primaryKeyword: "print recipes from social media",
    // Not the per-app phrases ("print TikTok recipes" and so on): each is
    // another page's primary, and this page links to all five instead.
    secondaryKeywords: [
      "print social media recipes",
      "save recipes from social media",
      "social media recipe printer",
      "print recipe from a reel",
      "keep recipes from social media",
    ],
    shortLabel: "Social media",
    pickerGroup: "source",
    intent: "Utility SEO",
    heroImage: "instagram",
    initialImportMode: "url",
    // The full import box, not a lone link field: a recipe on social media is
    // as often a screenshot or a copied caption as it is a link that imports.
    title: "Print Recipes from Social Media | Instagram, TikTok & More",
    description:
      "Print recipes from Instagram, TikTok, Pinterest, Facebook, and YouTube. Paste a social media link and turn it into a clean recipe you can print or save.",
    h1: "Print recipes from social media",
    anchor: "Print recipes from social media",
    lede:
      "Found a recipe on Instagram, TikTok, Pinterest, Facebook, or YouTube? Paste the post or video link and RecipePrinter turns it into a clean recipe with ingredients and instructions, ready to print or save.",
    hub: {
      label: "Guides for each app",
      slugs: [
        "print-instagram-recipes",
        "print-tiktok-recipes",
        "print-pinterest-recipes",
        "print-facebook-recipes",
        "print-youtube-recipes",
      ],
    },
    howToHeading: "How to print a recipe from social media",
    howTo: [
      {
        name: "Copy the post's link",
        text: "On Instagram, TikTok, Pinterest, Facebook, or YouTube, tap Share and copy the link to the post, Pin, Reel, or video.",
      },
      {
        name: "Paste it into RecipePrinter",
        text: "RecipePrinter looks for the recipe in the caption, description, linked page, and when available, the video's narration or on-screen text.",
      },
      {
        name: "Check the recipe",
        text: "Review the ingredients and instructions, then make any edits you want before printing.",
      },
      {
        name: "Print or save it",
        text: "Print it on a full page, or as a 4×6 recipe card with RecipePrinter Pro. You can also save it as a PDF.",
      },
    ],
    featureSections: [
      {
        heading: "One recipe box for every app",
        image: "tiktok-import",
        body:
          "Recipes are posted differently on every app. Instagram may put the recipe in a caption, TikTok might explain it in the video, and Pinterest may link to a blog.",
        afterBody: [
          "You don't need to figure out where the recipe is first. Paste the link and RecipePrinter checks the places it could be.",
          "Each app also has its own guide for what's different about it: how to print a recipe from Instagram posts and Reels, print a TikTok recipe, print a recipe from Pinterest, print a recipe from Facebook, and print a recipe from a YouTube video.",
        ],
        links: [
          { phrase: "print a recipe from Instagram", href: "/print-instagram-recipes" },
          { phrase: "print a TikTok recipe", href: "/print-tiktok-recipes" },
          { phrase: "print a recipe from Pinterest", href: "/print-pinterest-recipes" },
          { phrase: "print a recipe from Facebook", href: "/print-facebook-recipes" },
          { phrase: "print a recipe from a YouTube video", href: "/print-youtube-recipes" },
        ],
      },
      {
        heading: "Keep your favorite recipes close at hand",
        image: "card-in-box",
        body:
          "Saved posts are easy to lose in a folder full of hundreds of other recipes. A printed recipe is easier to find, cook from, and come back to.",
        afterBody: "Put it in a recipe box or binder and it's there when you need it.",
      },
      {
        heading: "Cook from paper, not from a paused video",
        image: "counter-card",
        body:
          "Videos are great for discovering recipes, but awkward to cook from. You end up pausing, rewinding, and touching your phone with messy hands.",
        afterBody:
          "RecipePrinter turns the recipe into ingredients and instructions you can keep on the counter while you cook. The original link stays with the recipe if you want to go back and watch the video.",
      },
    ],
    cookbookPitch: true,
    cookbookPitchBody:
      "Once you've saved enough recipes, you can turn them into a cookbook. Organize recipes into chapters, rearrange them, and build the whole book in RecipePrinter. Then download the finished PDF to print at home or have it printed anywhere.",
    cookbookPitchLink: { phrase: "turn them into a cookbook", href: "/cookbook-maker" },
    faqHeading: "Social media recipe questions",
    faqs: [
      {
        question: "Which apps does it work with?",
        answer:
          "Instagram, TikTok, Pinterest, Facebook, and YouTube. Copy the link to the post, Pin, Reel, or video and paste it into the same box. Links to recipe websites work too.",
        links: [
          { href: "/print-instagram-recipes", label: "Print Instagram recipes" },
          { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
          { href: "/print-pinterest-recipes", label: "Print Pinterest recipes" },
          { href: "/print-facebook-recipes", label: "Print Facebook recipes" },
          { href: "/print-youtube-recipes", label: "Print YouTube recipes" },
        ],
      },
      {
        question: "What if the recipe is only in the video?",
        answer:
          "RecipePrinter checks the caption or description first. For TikTok and YouTube, it can also read what the creator says when the video has captions, and on TikTok, text added on screen in TikTok. Not every video has these, so check the amounts before you print and add anything that's missing.",
      },
      {
        question: "Do I need to connect my accounts?",
        answer:
          "No. You never sign in to Instagram, TikTok, or any other app through RecipePrinter, and it never sees your saved posts or boards. It only works from the link, screenshot, or text you give it.",
      },
      {
        question: "What if a link won't open?",
        answer:
          "Posts from private accounts and members-only Facebook groups usually can't be read from a link. Copy the recipe text and paste it in, or upload a screenshot and RecipePrinter reads the recipe from the image.",
        links: [{ href: "/print-recipe-from-screenshot", label: "Print a recipe from a screenshot" }],
      },
      {
        question: "Can I print several saved recipes at once?",
        answer:
          "Yes, with RecipePrinter Pro. Add recipes one at a time from any app, then print them together in one job, with the same card size and theme on all of them. On the free plan, you print one recipe at a time.",
        links: [{ href: "/print-multiple-recipes", label: "Print multiple recipes at once" }],
      },
      {
        question: "Is it free?",
        answer:
          `Yes, printing full pages is free, and you get ${FREE_IMPORTS_PHRASE}. Pro (${PRO_PRICE_SENTENCE}) gives unlimited link and text imports, 4×6 cards and printing several recipes at once.`,
      },
    ],
    links: [
      { href: "/print-instagram-recipes", label: "Print Instagram recipes" },
      { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
      { href: "/print-pinterest-recipes", label: "Print Pinterest recipes" },
      { href: "/recipe-card-printer", label: "Make printable recipe cards" },
    ],
  },
  {
    slug: "screen-free-cooking",
    opensAs: ["page"],
    primaryKeyword: "screen-free cooking",
    secondaryKeywords: [
      "cook without your phone",
      "cooking without a phone",
      "print recipes instead of using your phone",
      "printed recipes",
      "screen-free kitchen",
    ],
    shortLabel: "Cooking without a screen",
    intent: "Organization SEO",
    layout: "capture-first",
    heroImage: "counter-card",
    initialImportMode: "url",
    importSubmitLabel: "Put it on paper",
    // The Link field already lists the apps and recipe sites under itself
    // (ImportPanel), so this names only what that line leaves out.
    importHint: "Screenshots, photos, and pasted recipe text work too.",
    title: "Screen-Free Cooking | Cook Without Your Phone",
    description:
      "Turn recipes from websites, social media, screenshots, and photos into printed recipes. Cook without keeping your phone open on the counter.",
    h1: "Cook without your phone",
    anchor: "Cook without your phone",
    lede:
      "Your phone is where recipes are found. It doesn't have to be where they're cooked. Turn recipes from websites, social media, screenshots, or photos into something you can print and keep in the kitchen.",
    howToHeading: "How to take your recipes off the screen",
    howTo: [
      {
        name: "Choose the recipes you cook",
        text: "Start with the recipes you come back to. Instead of keeping hundreds of saved posts and screenshots, put the ones you use on paper.",
      },
      {
        name: "Bring them in from wherever they are",
        text: "Paste a recipe link, upload a screenshot or photo, or paste the recipe text. RecipePrinter turns it into ingredients and instructions you can review.",
      },
      {
        name: "Print them",
        text: "Print it on a full page for a binder, or as a 4×6 recipe card with RecipePrinter Pro. You can also save it as a PDF.",
      },
      {
        name: "Leave the phone in the other room",
        text: "Put the printed recipe where you cook. No notifications, no dimmed screen, and no unlocking your phone with messy hands.",
      },
    ],
    featureSections: [
      {
        heading: "Open the recipe and nothing else",
        image: "before-after",
        body:
          "Looking up a recipe on your phone also means opening notifications, messages, ads, and everything else fighting for your attention.",
        afterBody:
          "A printed recipe does one job. The ingredients and instructions stay open on the counter until you're done.",
      },
      {
        heading: "Paper doesn't sleep, ring, or need charging",
        image: "photo-recipe-card",
        body:
          "A screen dims halfway through a recipe. A phone rings. A clean finger turns into a messy one.",
        afterBody:
          "Paper stays open on the counter, takes a splash, and is still on the right step when you come back.",
      },
      {
        heading: "A recipe box instead of a camera roll",
        image: "card-in-box",
        body:
          "Saved recipes pile up out of sight. Screenshots disappear into your camera roll, and saved posts get buried under hundreds of others.",
        afterBody: [
          "Printed recipes give the ones you cook a place to live. Keep them in a recipe box or a recipe binder, and add to the collection over time.",
          "When the collection gets bigger, you can turn it into a cookbook.",
        ],
        links: [
          { phrase: "recipe binder", href: "/recipe-binder" },
          { phrase: "turn it into a cookbook", href: "/make-your-own-cookbook" },
        ],
      },
    ],
    faqHeading: "Questions about cooking without a screen",
    faqs: [
      {
        question: "Don't I need a phone to get the recipes onto paper?",
        answer:
          "Screen-free cooking doesn't mean never using a screen. You may use your phone or computer to bring the recipe into RecipePrinter, but once it's printed, the recipe lives on paper. Print the ones you cook most and build up a collection.",
      },
      {
        question: "What's the best way to keep printed recipes?",
        answer:
          "For full-page recipes, a binder with sheet protectors works well, and the sleeves keep the pages clean. For 4×6 recipe cards, use a recipe box or a card file.",
        links: [
          { href: "/recipe-binder", label: "Build a recipe binder" },
          { href: "/recipe-card-printer", label: "Make 4×6 recipe cards" },
        ],
      },
      {
        question: "Can I print recipes I've saved on Instagram or TikTok?",
        answer:
          "Yes. Paste the post's link into RecipePrinter. On Instagram, it reads the recipe from the caption, the creator's own comment, a recipe site the post links to, or text in the post's photo. On TikTok, it checks the caption and, when the video has them, its spoken captions and on-screen text. Some posts don't include the full recipe, so check it before you print.",
        links: [
          { href: "/print-instagram-recipes", label: "Print Instagram recipes" },
          { href: "/print-tiktok-recipes", label: "Print TikTok recipes" },
        ],
      },
      {
        question: "Can I print a recipe from a screenshot?",
        answer:
          "Yes. Upload a screenshot and RecipePrinter turns the recipe in the image into an editable recipe before you print it. Photos of handwritten recipe cards work the same way.",
        links: [{ href: "/print-recipe-from-screenshot", label: "Print a recipe from a screenshot" }],
      },
      {
        question: "Does it cost anything?",
        answer: `The basics are free with no account: ${FREE_IMPORTS_PER_WINDOW} recipe imports every ${FREE_IMPORT_WINDOW_DAYS} days, editing them, and printing or saving full-page recipes. RecipePrinter Pro (${PRO_PRICE_SENTENCE}) adds ${PRO_INCLUDES_PHRASE}.`,
      },
    ],
    links: [
      { href: "/print-recipe-without-ads", label: "Print recipes without ads" },
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/recipe-card-printer", label: "Make printable recipe cards" },
      { href: "/print-social-media-recipes", label: "Print recipes from social media" },
      { href: "/print-meal-plan-recipes", label: "Print a week of dinners" },
    ],
  },
  {
    slug: "print-meal-plan-recipes",
    opensAs: ["page"],
    primaryKeyword: "print meal plan recipes",
    // The step AFTER planning: RecipePrinter is not a meal planner or grocery
    // app (lib/seo.ts FAQ, llms.txt), so no "meal planner" terms here. And not
    // "print multiple recipes": /print-multiple-recipes owns the general
    // feature; this page owns this week's recipes, printed together.
    secondaryKeywords: [
      "print recipes for the week",
      "weekly meal plan recipes",
      "printable meal plan recipes",
      "weekly dinner recipes",
      "print recipes for meal prep",
    ],
    shortLabel: "A week of dinners",
    pickerGroup: "output",
    intent: "Organization SEO",
    layout: "capture-first",
    heroImage: "counter-card",
    initialImportMode: "url",
    importSubmitLabel: "Add the first recipe",
    title: "Print Meal Plan Recipes for the Week | RecipePrinter",
    description:
      "Already planned your dinners? Add recipes from websites, social media, screenshots, or text and print the whole week's recipes together.",
    h1: "Print a week of dinners in one go",
    anchor: "Print a week of dinners",
    lede:
      "Plan the week however you like. Then add each recipe to RecipePrinter and print the whole week's dinners together, so the recipes are already on the counter when you need them.",
    howToHeading: "How to print your meal plan recipes",
    howTo: [
      {
        name: "Pick the week's recipes",
        text: "Choose the dinners wherever you normally plan them: a meal-planning app, a notebook, saved posts, recipe sites, or your own recipes.",
      },
      {
        name: "Add each one",
        text: "Paste a recipe link, upload a screenshot or photo, or paste the recipe text. Review the ingredients and instructions, then add the next recipe.",
      },
      {
        name: "Print them together",
        text: "With RecipePrinter Pro, print the week's recipes at once instead of opening and printing each one separately.",
      },
      {
        name: "Keep them where you cook",
        text: "Clip them to the fridge, leave them on the counter, or file them in a binder. When it's time to cook, the recipe is already there.",
      },
    ],
    featureSections: [
      {
        heading: "One print job, not five",
        image: "card",
        imageAlt:
          "Five printed recipe cards in different designs fanned across a counter, enough for a week of dinners.",
        body:
          "Opening five recipe pages, scrolling past the ads, and printing each one separately is the part that's easy to put off.",
        afterBody: [
          "With RecipePrinter Pro, you add the recipes for the week and print them all at once.",
          "Full-page recipes can still be printed one at a time for free.",
        ],
      },
      {
        heading: "Every night's recipe, already printed",
        image: "photo-recipe-card",
        body:
          "When dinner is already printed, nobody has to find the right tab, unlock a phone, or scroll past the story to reach the ingredients.",
        afterBody: "The week's recipes can stay somewhere everyone in the house can see them.",
      },
      {
        heading: "Keep your weekly favorites handy",
        image: "card-in-box",
        body:
          "Most weeks repeat at least a few favorite dinners. Keep the recipes you use most in a binder or recipe box, and next time they're on the meal plan you won't have to find them again.",
        links: [{ phrase: "binder", href: "/recipe-binder" }],
      },
    ],
    faqHeading: "Meal plan printing questions",
    faqs: [
      {
        question: "Does RecipePrinter plan my meals or make a grocery list?",
        answer:
          "No. RecipePrinter doesn't choose your meals or build a grocery list. Plan the week in whatever app, notebook, or calendar you already use, then bring the recipes into RecipePrinter to print.",
      },
      {
        question: "Can I print the whole week at once?",
        answer:
          "Yes. RecipePrinter Pro lets you print several recipes at once: add each of the week's recipes, then print them together, with the same size and theme on all of them.",
        links: [{ href: "/print-multiple-recipes", label: "Print multiple recipes at once" }],
      },
      {
        question: "Can I mix recipes from websites, social media, and screenshots?",
        answer:
          "Yes. The recipes you print together can come from different places. Paste links from recipe sites or social posts, upload screenshots or photos, or add recipe text, and they all print in the same layout.",
        links: [{ href: "/print-social-media-recipes", label: "Print recipes from social media" }],
      },
      {
        question: "Should I print full pages or recipe cards?",
        answer:
          "Full-page recipes are easier to read from across the kitchen and work well in a binder. 4×6 cards suit recipes you make often and want to keep in a recipe box; they need RecipePrinter Pro.",
        links: [
          { href: "/recipe-card-printer", label: "Make printable recipe cards" },
          { href: "/recipe-binder", label: "Build a recipe binder" },
        ],
      },
      {
        question: "Is it free?",
        answer: `Printing a full-page recipe is free, one recipe at a time, with no account, and you get ${FREE_IMPORTS_PHRASE}. Printing several recipes at once, 4×6 cards, and premium themes are RecipePrinter Pro, ${PRO_PRICE_SENTENCE}.`,
      },
    ],
    links: [
      { href: "/print-multiple-recipes", label: "Print multiple recipes at once" },
      { href: "/screen-free-cooking", label: "Cook without your phone" },
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/print-social-media-recipes", label: "Print recipes from social media" },
    ],
  },
  {
    slug: "organize-recipes",
    opensAs: ["page"],
    copyReviewed: "2026-10-02",
    captureHeading: "Start with one recipe",
    importSubmitLabel: "Make it printable",
    initialImportMode: "url",
    layout: "capture-first",
    primaryKeyword: "organize recipes",
    secondaryKeywords: [
      "how to organize recipes",
      "organize recipes from different places",
      "organize online recipes",
      "organize printed recipes",
      "recipe organization ideas",
      "recipe binder",
      "recipe box",
      "organize recipes digitally and on paper",
      "print saved recipes",
      "organize family recipes",
    ],
    cookbookPitch: true,
    shortLabel: "An organized collection",
    pickerGroup: "output",
    intent: "Organization SEO",
    title: "How to Organize Recipes | RecipePrinter",
    description:
      "Organize recipes from websites, social media, screenshots, photos, apps, and handwritten cards into a consistent format for printing.",
    h1: "Organize your recipes",
    lede:
      "Bring recipes from websites, social media, screenshots, photos, apps, and handwritten cards into one place. Then print matching recipe pages or cards for a binder, recipe box, or cookbook.",
    howToHeading: "How to organize recipes from different places",
    howTo: [
      {
        name: "Bring your recipes into one place",
        text: "Paste a recipe link, upload a screenshot or photo, import from a recipe app, or add recipe text. They all end up side by side, in the same layout.",
      },
      {
        name: "Choose the recipes worth keeping",
        text: "Pick the recipes you come back to and turn them into clean printable copies instead of leaving them scattered across bookmarks, apps, and saved posts.",
      },
      {
        name: "Choose a consistent recipe format",
        text: "Use 4×6 recipe cards with RecipePrinter Pro for a recipe box, or print full pages for a binder. Keeping one format makes the collection easier to browse and add to over time.",
      },
      {
        name: "Give every printed recipe a permanent place",
        text: "Store printed recipes in a recipe box, binder, or cookbook as soon as you print them so the collection stays organized instead of turning into another stack of paper.",
      },
    ],
    featureSections: [
      {
        heading: "Organize recipes saved across websites, apps, and social media",
        image: "cookpilot-export",
        body:
          "Recipes tend to end up everywhere: browser bookmarks, Pinterest boards, saved social posts, recipe apps, screenshots, photos, and handwritten cards. RecipePrinter brings them into one place, so you can turn the recipes you want to keep into a consistent printed collection.",
        afterBody: "If your recipes are in Paprika, you can print them or make a cookbook from your export.",
        links: [
          { phrase: "print them", href: "/print-paprika-recipes" },
          { phrase: "make a cookbook from your export", href: "/paprika-to-cookbook" },
        ],
      },
      {
        heading: "Organize printed recipes in a recipe box or binder",
        image: "card-in-box",
        body:
          "4×6 recipe cards from RecipePrinter Pro work well in a recipe box with dividers, while full pages fit naturally into a three-ring binder. Choose the format that matches how you cook, then keep new recipes in the same format so the collection stays easy to browse.",
      },
      {
        heading: "Keep digital copies of your printed recipes too",
        image: "pdf-search",
        body:
          "Paper and digital recipes do not have to be an either-or choice. Save a PDF copy of a recipe alongside the printed version so you can search or share it later while still keeping a paper copy in the kitchen.",
      },
    ],
    cookbookPitchHeading: "Turn an organized recipe collection into a cookbook",
    cookbookPitchBody:
      "Once you have a collection of recipes worth keeping, you can bring them together in a cookbook. Organize recipes into chapters, add a cover and table of contents, then download the finished cookbook as a PDF to print at home or at a print shop.",
    faqHeading: "Questions about organizing recipes",
    faqs: [
      {
        question: "What is the easiest way to organize online recipes?",
        answer:
          "Bring the recipes you want to keep into one consistent system instead of trying to organize every saved link. RecipePrinter can turn recipe links, screenshots, photos, app imports, and pasted text into printable recipes for a binder, recipe box, or cookbook.",
      },
      {
        question: "What categories should I use for a recipe binder?",
        answer:
          "Start with broad categories that match how you cook, such as breakfast, mains, sides, baking, desserts, and drinks. Add more sections only when a category becomes large enough to need them.",
        links: [
          { href: "/recipe-binder", label: "Recipe binder ideas" },
        ],
      },
      {
        question: "Is it better to keep recipes digitally or on paper?",
        answer:
          "Both can work well together. A digital or PDF copy is easier to search and share, while a printed recipe is often easier to use in the kitchen. Keeping both gives you a backup without forcing you to cook from a screen.",
      },
      {
        question: "How do I organize recipes in a binder?",
        answer:
          "Print recipes in a consistent full-page format, group them into broad sections, and use dividers to make recipes easy to find. RecipePrinter can format recipes as printable pages so new recipes can be added to the same collection over time.",
        links: [
          { href: "/recipe-binder", label: "Recipe binder ideas" },
          { href: "/recipe-card-printer", label: "Printable recipe cards" },
        ],
      },
      {
        question: "How should I store printed recipes?",
        answer:
          "Use a recipe box for 4×6 cards or a three-ring binder with sheet protectors for full-page recipes. Keeping each recipe in a permanent place also makes it easier to maintain the collection over time.",
      },
      {
        question: "Do I need an account to keep a collection together?",
        answer:
          "Not to get started. RecipePrinter keeps your work in this browser, and signing in saves your projects and cookbooks to your account so you can open them on any device.",
      },
    ],
    links: [
      { href: "/recipe-binder", label: "Recipe binder ideas" },
      { href: "/print-paprika-recipes", label: "Print Paprika recipes" },
      { href: "/print-pinterest-recipes", label: "Print Pinterest recipes" },
      { href: "/recipe-card-printer", label: "Printable recipe cards" },
      { href: "/family-recipe-book", label: "Build a family cookbook" },
      { href: "/print-meal-plan-recipes", label: "Print a week of dinners" },
    ],
  },
  {
    slug: "recipe-binder",
    opensAs: ["binder"],
    copyReviewed: "2026-12-30",
    importSubmitLabel: "Start a recipe binder",
    importHint: "Preview your recipe binder for free.",
    layout: "capture-first",
    primaryKeyword: "how to make a recipe binder",
    secondaryKeywords: [
      "recipe binder",
      "recipe binder ideas",
      "how to organize recipes in a binder",
      "organize recipes in a binder",
      "recipe binder organization",
      "recipe binder categories",
      "printable recipe binder",
      "recipe binder pages",
      "recipe binder printables",
      "recipe binder with table of contents",
      "family recipe binder",
      "recipe binder from online recipes",
    ],
    shortLabel: "A binder",
    pickerGroup: "output",
    intent: "Organization SEO",
    heroImage: "binder-cover",
    title: "Printable Recipe Binder Maker | RecipePrinter",
    description:
      "Create your own recipe binder with matching printable recipe pages, a personalized cover and organized sections. Add your favorite recipes and print at home.",
    h1: "Make a printable recipe binder",
    breadcrumbLabel: "Recipe binder",
    anchor: "Make a recipe binder",
    lede:
      "Import your favorite recipes from websites, screenshots, handwritten cards and recipe apps. Create matching recipe pages, design a custom cover and organize your recipes into a binder you can keep adding to.",
    // The illustrated features cover the reasons (Amelia, 2026-12-30).
    proofQuoteOnly: true,
    closingCta: "Ready to organize your favorite recipes?",
    howToHeading: "How to make a recipe binder",
    howTo: [
      {
        name: "Add your favorite recipes",
        text: "Import recipes from websites, screenshots, handwritten cards and recipe apps. RecipePrinter automatically turns them into matching, printable pages.",
      },
      {
        name: "Preview your recipe binder",
        text: "See how your recipes look together, edit their details and try different designs for free.",
      },
      {
        name: "Make it your own",
        text: "Design your cover and organize recipes into sections with dividers and an automatically generated table of contents.",
      },
      {
        name: "Print and assemble your binder",
        text: "Download your binder as a PDF, print it at home and place the pages in a standard three-ring binder.",
      },
    ],
    // The price in one line under the steps, not inside one (Amelia, 2026-12-30).
    howToAfter: {
      text: `Start and preview your binder for free. Customize and download it with RecipePrinter Studio for ${STUDIO_MONTHLY_PRICE}/month.`,
      links: [{ phrase: "RecipePrinter Studio", href: "/pricing" }],
    },
    featureSections: [
      {
        heading: "Turn your existing recipes into matching pages",
        body:
          "Bring in recipes from your favorite websites, photos of handwritten recipe cards, screenshots and apps like Paprika. RecipePrinter automatically formats the ingredients, instructions and photos into matching printable pages. Handwriting becomes a typed recipe you can edit, and you can keep a photo of the original card beside it.",
        links: [
          { phrase: "handwritten recipe cards", href: "/digitize-recipe-cards" },
          { phrase: "Paprika", href: "/paprika-to-cookbook" },
        ],
        image: "addrecipes-cookbook",
      },
      {
        heading: "Create a custom cover and section dividers",
        body:
          "Choose a design for your binder and organize your recipes into sections like Breakfast, Dinner and Desserts. RecipePrinter automatically creates your table of contents and page numbers.",
        image: "binder-section-page",
      },
      {
        heading: "Print your recipe binder at home",
        // "Sized for", not "margins designed for": the 3-ring file is the
        // spiral one, with an even half-inch margin and no extra room at the
        // rings (lib/cookbookPresets.ts, us-letter).
        body:
          "Download your binder as a US Letter PDF, sized for a standard three-ring binder. Print the pages at home and slide them into sheet protectors.",
        image: "binder-recipe",
      },
      {
        heading: "Print matching pages as you find new recipes",
        body:
          "Once you've made your binder, use RecipePrinter Pro to print new recipes in the same style. Add them to your binder without having to download and reprint the entire collection.",
        image: "souvlaki",
        imageAlt: "One printed full page holding the whole Chicken Tzatziki Bowls recipe, beside the finished bowl.",
      },
    ],
    faqHeading: "Recipe binder questions",
    faqs: [
      {
        question: "How much does it cost to make a recipe binder?",
        answer:
          `RecipePrinter Studio is ${STUDIO_MONTHLY_PRICE}/month and includes custom covers, section dividers, personalized layouts and printable PDF downloads. Your first ${FREE_IMPORTS_PER_WINDOW} imports are free, and you can preview your binder before subscribing.`,
      },
      {
        question: "Can I use recipes I've already collected?",
        answer:
          "Yes! Import recipes from websites, screenshots, photos of handwritten cards, pasted text and recipe apps like Paprika. RecipePrinter automatically formats them into matching recipe pages you can edit.",
      },
      {
        question: "Can I add new recipes to my binder later?",
        answer:
          "Absolutely. You can return to your binder anytime to add recipes, create new sections or rearrange existing ones. You can also print individual matching recipe pages without reprinting your entire collection.",
      },
      {
        question: "Do I need to keep my Studio subscription?",
        answer:
          "Once you've designed and printed your binder, you can switch to RecipePrinter Pro to continue printing new recipe pages in the same style. You can return to Studio whenever you want to update your cover, section dividers or download your complete binder again.",
      },
      {
        question: "What size binder should I use?",
        answer:
          "A standard three-ring binder that fits US Letter (8.5 × 11 inch) paper works great. Slide your printed recipe pages into sheet protectors, which also protect them from spills while cooking.",
      },
      {
        question: "How should I organize my recipe binder?",
        answer:
          "Start with categories that reflect how you cook, such as breakfast, main dishes, sides and desserts. You can also organize recipes by season, occasion or family member. RecipePrinter automatically creates section dividers and a table of contents based on your organization.",
        links: [{ href: "/organize-recipes", label: "More recipe organization ideas" }],
      },
    ],
    links: [
      { href: "/organize-recipes", label: "Organize recipes" },
      { href: "/make-your-own-cookbook", label: "Make your own cookbook" },
      { href: "/cookbook-maker", label: "Online cookbook maker" },
      { href: "/print-multiple-recipes", label: "Print multiple recipes" },
      { href: "/recipe-card-printer", label: "Printable recipe cards" },
      { href: "/family-recipe-book", label: "How to make a family cookbook" },
    ],
  },
  {
    slug: "digitize-recipe-cards",
    opensAs: ["page"],
    copyReviewed: "2026-10-02",
    primaryKeyword: "digitize recipe cards",
    secondaryKeywords: [
      "scan recipe cards",
      "scan handwritten recipes",
      "recipe card scanner",
      "digitize handwritten recipes",
      "convert handwritten recipe to text",
      "handwritten recipe to text",
      "preserve handwritten recipes",
      "preserve family recipes",
      "old recipe cards",
      "turn handwritten recipe into printable recipe",
    ],
    shortLabel: "Handwritten recipe cards",
    pickerGroup: "source",
    intent: "Utility SEO",
    initialImportMode: "image",
    importFieldLabel: "Recipe card images",
    importUploadTitle: "Choose or drop photos",
    importPlaceholder:
      "Upload a photo or scan of your recipe card. Add the front and back together if the recipe continues onto both sides.",
    heroImage: "handwritten-card",
    title: "Digitize Recipe Cards & Handwritten Recipes | RecipePrinter",
    description:
      "Upload a photo or scan of a handwritten recipe card and turn it into editable recipe text you can print, save as a PDF, or keep for your family collection.",
    h1: "Digitize recipe cards",
    lede:
      "Turn handwritten recipe cards into clean, editable recipe text you can review, print, save as a PDF, or keep for your family collection. No retyping required.",
    howToHeading: "How to digitize a recipe card",
    howTo: [
      {
        name: "Photograph or scan the card",
        text: "Take a clear photo or scan of the entire recipe card. Keep the card flat, use good lighting, and make sure the handwriting is easy to see.",
      },
      {
        name: "Upload the recipe card images",
        text: "Upload the photo or scan to RecipePrinter. If the recipe continues onto the back or another card, add those images together as one recipe.",
      },
      {
        name: "Review the recipe",
        text: "RecipePrinter reads the handwriting and types it up as ingredients and instructions. Read them against the card and change anything you want different.",
      },
      {
        name: "Print or save it",
        text: "Print it on a full page, or as a 4×6 recipe card with RecipePrinter Pro. You can also save it as a PDF.",
      },
    ],
    featureSections: [
      {
        heading: "Turn handwriting into an editable recipe",
        body:
          "A photo preserves what the original recipe card looks like, but editable text is easier to use. RecipePrinter reads the handwriting and rebuilds the recipe as editable ingredients and instructions so you can correct faded words, fix amounts, and clean up the recipe before printing.",
        afterBody:
          "Instead of giving you one long block of text, RecipePrinter turns the card into a structured recipe that is easier to review, edit, print, and save.",
        image: "handwritten-to-printed",
      },
      {
        heading: "Digitize both sides of a handwritten recipe card",
        body:
          "Older recipe cards often continue onto the back. Upload photos or scans of both sides together and RecipePrinter can treat them as one recipe instead of two separate cards.",
      },
      {
        heading: "Cook from a copy and keep the original card safe",
        image: "card-in-box",
        body:
          "Keep the handwritten recipe card somewhere safe and use the clean RecipePrinter version for everyday cooking. You can print a fresh copy for a recipe box or binder while preserving the original handwriting, notes, stains, and history.",
        afterBody: "Have a whole box of them? You can turn a box of handwritten cards into a cookbook.",
        links: [{ phrase: "turn a box of handwritten cards into a cookbook", href: "/handwritten-recipes-to-cookbook" }],
      },
    ],
    cookbookPitch: true,
    cookbookPitchHeading: "Turn handwritten family recipes into a cookbook",
    cookbookPitchBody:
      `Once you have digitized the recipes worth keeping, you can bring them together into a family cookbook. Organize them into chapters, add a cover and table of contents, and download it ready to print with RecipePrinter Studio, the full cookbook designer.`,
    faqHeading: "Recipe card digitizing questions",
    faqs: [
      {
        question: "Do I need a scanner to digitize recipe cards?",
        answer:
          "No. A clear phone photo works well. Lay the card flat, avoid shadows, and make sure the handwriting is easy to see.",
      },
      {
        question: "Can RecipePrinter read handwritten recipes?",
        answer:
          "Yes. RecipePrinter reads handwritten recipe cards, including older and faded ones. Check the typed recipe against the card before printing or saving it; every word is editable.",
      },
      {
        question: "What if the recipe is written on both sides?",
        answer:
          "Upload photos or scans of the front and back together. RecipePrinter can use multiple images for one recipe so both sides are treated as the same recipe.",
      },
      {
        question: "Can I save a digitized recipe card as a PDF?",
        answer:
          `Yes. Once the recipe is ready, ${CARD_DOWNLOAD_STEP}.`,
      },
      {
        question: "Can I digitize old or faded recipe cards?",
        answer:
          "Yes. A clear photo is often enough, even when a card is faded or worn. Difficult handwriting or very faint text may need a little cleanup after the recipe is read.",
      },
      {
        question: "Can I convert a handwritten recipe to text?",
        answer:
          "Yes. RecipePrinter reads the handwritten recipe and turns the ingredients and instructions into editable text you can review, correct, print, or save.",
      },
      {
        question: "Can I digitize an entire recipe box?",
        answer:
          "Yes, a few cards at a time. Digitize each recipe as you work through the box, then print each recipe free as you go, or use RecipePrinter Pro to print several at once.",
      },
    ],
    links: [
      ...cookbookLinks("handwritten-recipes-to-cookbook", "preserve-family-recipes", "family-recipe-book", "cookbook-maker"),
      { href: "/print-recipe-from-photo", label: "Print a recipe from a photo" },
    ],
  },
  {
    slug: "preserve-family-recipes",
    opensAs: ["page"],
    importPlaceholder: "Photograph a handwritten card, or drop a scan",
    // Signed off on the writing. One image is still owed: "Keep the original,
    // cook from the copy" wants a photograph of the printed copy lying beside
    // the handwritten card it came from, which is the whole claim in one frame
    // and does not exist yet. It borrows `counter-card` until then, because the
    // hero already carries `handwritten-card` and a page should not show the
    // same photograph twice. Shoot that pair, register it in LandingVisuals,
    // and swap the key below.
    copyReviewed: "2026-09-03",
    captureHeading: "Start with one card",
    primaryKeyword: "preserve family recipes",
    secondaryKeywords: [
      "handwritten recipe preservation",
      "recipe keepsake",
      "family recipe book ideas",
      "recipe memory book",
    ],
    shortLabel: "Preserved family recipes",
    pickerGroup: "output",
    intent: "Preservation and Gift SEO",
    // Preservation by intent, but the thing someone wants here is to photograph
    // the card in their hand, so capture stays in the hero.
    layout: "capture-first",
    heroImage: "handwritten-card",
    initialImportMode: "image",
    title: "How to Preserve Family Recipes | RecipePrinter",
    description:
      "Preserve handwritten family recipes by turning old cards and photos into editable recipes you can print, save, and pass down.",
    h1: "Preserve family recipes",
    lede:
      "Photograph the card and RecipePrinter turns the handwriting into a clean printable recipe. One copy in a drawer becomes one for the kitchen, and one for everyone who asks for it.",
    howTo: [
      {
        name: "Photograph the card",
        text: "Lay it flat, get all four corners in frame, and upload the photo. Screenshots and typed-out recipes work the same way.",
      },
      {
        name: "Look it over",
        text: "Read it against the original and change anything you want different. Every line is editable.",
      },
      {
        name: "Print the working copy",
        text: "A full page for the binder, or a 4×6 card for the box with Pro. The copy goes in the kitchen, and the original stays where it is.",
      },
      {
        name: "Gather them when you're ready",
        text: "Once there are enough, they can become a bound cookbook with a cover, chapters and a table of contents.",
      },
    ],
    featureSections: [
      {
        heading: "Keep the original, cook from the copy",
        body:
          "A printed copy does the kitchen work: the counter, the splashes, the binder, the fridge door. The handwritten card stays wherever you keep it, exactly as it is, and it's still the family recipe every time you cook from the copy.",
        image: "handwritten-to-printed",
      },
      {
        heading: "Keep their handwriting with the recipe",
        body:
          "Keep the photo of the card on the recipe, beside the typed version. The measurements end up in type you can read from across a kitchen, and the hand they were written in is still on the page, which is usually the part that matters most.",
        image: "handwritten-card",
      },
    ],
    faqHeading: "Questions about preserving family recipes",
    faqs: [
      {
        question: "Will it read my grandmother's handwriting?",
        answer:
          "Usually. Faded pencil and cursive are the hard ones, and it won't always catch every word. Whatever it does read arrives as an editable recipe, so you're tidying a line here and there rather than typing the card out from scratch.",
      },
      {
        question: "What if the card is too faded to read?",
        answer:
          "You can type it in, and nothing changes from there. The recipe gets the same clean page, the same full-page or 4×6 layout, and the same place in a book later.",
      },
      {
        question: "Can I keep who it came from?",
        answer:
          "Yes. A recipe carries a note of its own, and that is where the name goes, or the year, or the thing they always said about it.",
      },
      {
        question: "Do these have to become a cookbook?",
        answer:
          `No. Printing one card and stopping there is enough. When you want a bound cookbook with a cover and chapters, RecipePrinter Studio (${STUDIO_MONTHLY_PRICE} a month) is the full cookbook designer. ${STUDIO_MONTHLY_NOTE}`,
      },
    ],
    links: [
      ...cookbookLinks("digitize-recipe-cards", "handwritten-recipes-to-cookbook", "family-recipe-book", "cookbook-maker"),
      { href: "/print-recipe-from-photo", label: "Print a recipe from a photo" },
    ],
  },
  {
    slug: "family-recipe-book",
    opensAs: ["cookbook"],
    copyReviewed: "2026-10-07",
    imagesReviewed: "2026-10-07",
    // Guide intent, but the input belongs at the top like everywhere else: a
    // book starts with one recipe, and asking for it below three sections of
    // explanation buried the only thing there is to do.
    layout: "capture-first",
    heroImage: "handwritten-to-printed-hero",
    // Only the customer quote, straight after the steps: no "Why
    // RecipePrinter" (Amelia, 2026-12-19).
    proofQuoteOnly: true,
    proofAfterHowTo: true,
    primaryKeyword: "family recipe book",
    secondaryKeywords: [
      "create a family cookbook",
      "recipe memory book",
      "custom cookbook",
    ],
    shortLabel: "A family cookbook",
    pickerGroup: "output",
    intent: "Preservation and Gift SEO",
    title: "Make Your Own Family Recipe Book | RecipePrinter",
    description:
      "Create a family recipe book from handwritten recipe cards and family favorites. RecipePrinter automatically builds a cookbook you can personalize and print.",
    h1: "Make your own family recipe book",
    lede:
      "Turn your family's favorite recipes into a cookbook everyone can have a copy of. RecipePrinter automatically imports recipes from handwritten cards, screenshots and links and puts your book together for you.",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    howTo: [
      {
        name: "Gather your family recipes",
        text: whenCollecting(
            "Start with the recipes you have, then send your family a link so they can add theirs.",
            "Ask everyone for the dishes they're known for. A photo of a handwritten card, a screenshot or a link is all you need.",
          ),
      },
      {
        name: "Import them into RecipePrinter",
        text: "Upload the photos and paste the links. RecipePrinter types up each recipe and lays out its page for you.",
      },
      {
        name: "Preview your cookbook for free",
        text: `See your family's recipes as cookbook pages. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design your family cookbook",
        text: "Create your cover, add family photos and write a dedication. Make chapters for meals, holidays or family members, and the table of contents takes care of itself.",
      },
      {
        name: "Choose how to print it",
        text: "Download a print-ready PDF, then print copies for the family at home, at a print shop or through an online printer.",
      },
    ],
    featureSections: [
      ...(collectRecipesLive()
        ? [
            {
              heading: "Collect recipes from the whole family",
              image: "collected-recipes",
              body: "Share one link with the family, and everyone can send you a recipe from their phone. They can take a photo of an old recipe card, paste a link or type it out, and they don't need an account. Each recipe comes with their name, and you choose what goes in the book.",
              afterBody: `Start collecting recipes. ${COLLECT_PLAN_SENTENCE}`,
              links: [{ phrase: "Start collecting recipes", href: "/collect-recipes" }],
            },
          ]
        : []),
      {
        heading: "Everyone's favorites in one cookbook",
        image: "organize-cookbook",
        body:
          `From Dad's Sunday pancakes to Grandma's Christmas cookies, collect recipes from across the family. Organize them into chapters and include the name of the person each recipe came from.`,
      },
      {
        heading: "Keep the stories behind the recipes",
        // The dedication page: Amelia's pick (2026-12-19), unlike the hero.
        image: "dedication-page",
        body:
          "Include photos of family members, memories of cooking together and the little tips that have been passed down over the years. You can even include a photo of the original handwritten recipe alongside the typed version.",
      },
      {
        heading: "A copy for everyone in the family",
        body:
          "Create your cookbook once and print as many copies as you'd like. Keep a copy in your own kitchen, give one to your children or bring copies to your next family reunion.",
        afterBody: "Read our cookbook printing guide.",
        links: [{ phrase: "cookbook printing guide", href: "/how-to-print-a-cookbook" }],
        image: "spiral-and-binder",
      },
    ],
    faqHeading: "Family recipe book questions",
    faqs: [
      {
        question: "Can I start my cookbook before I've gathered all the recipes?",
        answer:
          "Yes! Start with the recipes you already have and continue adding more as your family sends them to you.",
      },
      {
        question: "Can other family members contribute recipes?",
        answer:
          whenCollecting(
            STUDIO_COLLECT_ANSWER,
            "Ask them to send their recipes by text or email. You can import their photos, screenshots, links and written recipes directly into your family cookbook.",
          ),
      },
      ...(collectRecipesLive()
        ? [
            {
              question: "How do I get my family to send their recipes?",
              answer:
                "Ask each person for one recipe, and name the dish if you already have one in mind. Send your link in the family group chat with a date you'd like them by. If a relative isn't comfortable on a phone, take a photo of their recipe card for them the next time you visit.",
            },
          ]
        : []),
      {
        question: "Can I include old handwritten family recipes?",
        answer:
          "Yes. Photograph or scan the original recipe cards and RecipePrinter will turn them into editable recipes. You can also include the original handwriting as a photo in your cookbook.",
      },
      {
        question: "How much does it cost to make a family recipe book?",
        answer:
          `RecipePrinter Studio costs ${STUDIO_MONTHLY_PRICE} per month and includes ${STUDIO_COST_INCLUDES_PHRASE}. You can preview your cookbook for free and cancel Studio once you've finished your book.`,
      },
      {
        question: "Do I have to pay RecipePrinter for every copy of my cookbook?",
        answer:
          "No. Your downloaded PDF is yours to keep and print as many times as you'd like. If you choose to have it professionally printed, you'll pay the printing service directly.",
      },
    ],
    links: cookbookLinks("cookbook-maker", "make-your-own-cookbook", "handwritten-recipes-to-cookbook", "preserve-family-recipes", "christmas-recipe-book", "how-to-print-a-cookbook"),
  },
  {
    slug: "make-your-own-cookbook",
    opensAs: ["cookbook"],
    copyReviewed: "2026-10-06",
    imagesReviewed: "2026-10-06",
    primaryKeyword: "make your own cookbook",
    // The how-to guide. Tool searches ("create your own cookbook", "make a
    // cookbook online") belong to /cookbook-maker, which this page links to
    // in its copy. Google was showing this page for "cookbook maker" at
    // position 53 while /cookbook-maker sat at 17 (Search Console,
    // 2026-11-18), so the two pages split those searches.
    secondaryKeywords: [
      "how to make a cookbook",
      "how to make your own cookbook",
      "how to make a family cookbook",
      "how to organize a cookbook",
      "how many recipes in a cookbook",
      "what to put in a cookbook",
    ],
    shortLabel: "Your own cookbook",
    intent: "Organization SEO",
    // The hero is the button and its free-preview line (capture-first);
    // the how-to guide follows straight after it.
    layout: "capture-first",
    // The card guide-first pages show, kept when the layout changed.
    heroCardKey: "pesto",
    heroImage: "printed-cookbook",
    proofQuoteOnly: true,
    proofAfterHowTo: true,
    heroImageAlt: "A homemade cookbook open to a recipe page beside a full-page photo of the finished dish.",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    title: "How to Make Your Own Cookbook, Step by Step | RecipePrinter",
    description:
      "Learn how to make your own cookbook, from choosing recipes to organizing chapters and printing your book. RecipePrinter takes care of the design for you.",
    h1: "How to make your own cookbook",
    lede:
      "Making your own cookbook is easier than you might think. Start with the recipes you've collected over the years and let RecipePrinter put your cookbook together for you, ready to personalize and print.",
    howToHeading: "Make your cookbook in five steps",
    howTo: [
      {
        name: "Gather your recipes",
        text: `Start with your favorites from websites, handwritten cards, screenshots and recipe apps.${whenCollecting(" You can also share one link and let friends and family add theirs.")}`,
      },
      {
        name: "Import them into RecipePrinter",
        text: "Paste a link, upload a photo or bring in recipes from an app. RecipePrinter types up each one and lays out its page for you.",
      },
      {
        name: "Preview your cookbook for free",
        text: `Page through your own recipes as a cookbook. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design your cookbook",
        text: "Choose a design, create your cover and group recipes into chapters. Add photos, notes or a dedication, and the page numbers keep up.",
      },
      {
        name: "Choose how to print it",
        text: "Download a print-ready PDF for your home printer, a local print shop or an online printer like Lulu or Blurb.",
      },
    ],
    featureSections: [
      {
        heading: "How many recipes should a cookbook have?",
        exampleCookbook: true,
        body:
          "There's no right number. A small gift book can feel complete with 20 or 30 recipes, and a full family collection can run past 100. Start with the recipes you'd be sorry to lose, then add the ones people always ask you for.",
        afterBody:
          "In RecipePrinter's online cookbook maker you can keep adding recipes after you start, so the first version doesn't have to be the final one.",
        links: [{ phrase: "online cookbook maker", href: "/cookbook-maker" }],
      },
      {
        heading: "Ways to organize your cookbook",
        image: "organize-cookbook",
        body:
          "Most cookbooks follow the meal: breakfast, mains, sides, desserts. A family cookbook often works better by person, and a holiday book by occasion. Choose the order you'd reach for in the kitchen.",
        afterBody:
          "Chapters can be renamed and recipes moved at any time, and the table of contents and page numbers follow along.",
      },
      {
        heading: "Designing your own cookbook",
        image: "dedication-page",
        body:
          "Choose your cover and recipe page designs, add personal photos and write a dedication. You can also customize each chapter with its own photos and introduction.",
      },
      {
        heading: "Getting your cookbook printed",
        body:
          "Print your cookbook at home, have it spiral-bound at a print shop or order a hardcover through an online printing service. Learn more about how to print your cookbook.",
        links: [{ phrase: "how to print your cookbook", href: "/how-to-print-a-cookbook" }],
        image: "spiral-and-binder",
      },
    ],
    faqHeading: "Questions about making your own cookbook",
    faqs: [
      {
        question: "Can I make a cookbook from recipes I already have?",
        answer:
          "Yes! RecipePrinter automatically imports and formats recipes from websites, social media, handwritten recipe cards, photos, screenshots and supported recipe apps.",
        links: [{ href: "/paprika-to-cookbook", label: "Make a cookbook from Paprika recipes" }],
      },
      {
        question: "Do I need to design every page of my cookbook?",
        answer:
          "No. RecipePrinter automatically lays out your recipes, creates your table of contents and manages your page numbers. You can focus on choosing your designs and personalizing your book.",
      },
      {
        question: "How much does it cost to make your own cookbook?",
        answer:
          `You can preview your cookbook for free. RecipePrinter Studio costs ${STUDIO_MONTHLY_PRICE} per month and includes ${STUDIO_COST_INCLUDES_PHRASE}. You can cancel once you've finished your cookbook. Printing costs are separate.`,
      },
      {
        question: "Can I use my own cover or chapter page designs?",
        answer:
          "Yes! You can upload your own designs or customize one of ours using your own photos and text.",
      },
      {
        question: "Can I print just one copy of my cookbook?",
        answer:
          "Yes. Your finished cookbook is downloaded as a PDF, so you can print one copy for yourself or as many as you'd like to share with others.",
      },
      {
        question: "Can I add more recipes to my cookbook later?",
        answer:
          "Yes. Your recipes and cookbooks stay saved even after you cancel Studio. You can continue adding and editing recipes and resubscribe when you're ready to customize or download your updated cookbook.",
      },
    ],
    links: cookbookLinks("cookbook-maker", "family-recipe-book", "handwritten-recipes-to-cookbook", "recipe-book-gift", "how-to-print-a-cookbook", "printable-cookbook-pdf"),
  },
  {
    slug: "cookbook-maker",
    opensAs: ["cookbook"],
    copyReviewed: "2026-10-06",
    imagesReviewed: "2026-10-06",
    primaryKeyword: "cookbook maker",
    // The tool page: every "make/create a cookbook" search that wants to start
    // one. /make-your-own-cookbook keeps the how-to searches.
    secondaryKeywords: [
      "online cookbook maker",
      "online cookbook creator",
      "create a cookbook online",
      "make a cookbook online",
      "create your own cookbook",
      "cookbook making website",
      "recipe book creator",
      "recipe book maker",
      "cookbook creator",
      "custom cookbook maker",
      "cookbook template",
      "cookbook software",
      // Same tool, different word: a separate "designer" page would be a
      // duplicate of this one. The design row below carries it.
      "cookbook designer",
      "recipe book designer",
      "cookbook design software",
    ],
    shortLabel: "Cookbook maker",
    intent: "Organization SEO",
    layout: "capture-first",
    heroImage: "cookbook-cover-wide",
    proofQuoteOnly: true,
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    title: "Online Cookbook Maker with Automatic Recipe Imports",
    description:
      "Create a personalized cookbook with automatic recipe imports, formatted recipe pages, custom covers, chapters and a table of contents built for you.",
    h1: "Online cookbook maker",
    lede:
      "All you need are your recipes. RecipePrinter automatically imports them, lays out your cookbook and takes care of everything from the cover to the page numbers.",
    heroImportTypes: true,
    // The cookbook hub. /features links here once instead of showing every
    // cookbook page as an equal chip, and "Cookbook guides" hands the visitor
    // on to the page for the book they're making. Kept to the five guides a
    // visitor here most likely needs; the rest are a link away from these.
    cookbookGuides: {
      heading: "Cookbook guides",
      // Grouped by what the visitor is doing (2026-12-19), and limited to the
      // cookbook pages with search demand or purchases in Search Console and
      // PostHog. Recipe cards, binders and digitizing are not cookbook jobs and
      // stay in "More ways" below.
      groups: [
        {
          title: "Making a cookbook",
          items: [
            { slug: "make-your-own-cookbook", label: "Make your own cookbook" },
            { slug: "family-recipe-book", label: "Create a family cookbook" },
            { slug: "handwritten-recipes-to-cookbook", label: "Turn handwritten recipes into a cookbook" },
            { slug: "paprika-to-cookbook", label: "Make a cookbook from Paprika" },
          ],
        },
        {
          title: "Cookbooks as gifts",
          items: [
            { slug: "recipe-book-gift", label: "Recipe book gift ideas" },
            { slug: "christmas-recipe-book", label: "Christmas recipe books" },
            { slug: "bridal-shower-recipe-book", label: "Bridal shower recipe books" },
          ],
        },
        {
          title: "Printing your cookbook",
          items: [
            { slug: "how-to-print-a-cookbook", label: "How to print a cookbook" },
            { slug: "printable-cookbook-pdf", label: "Printable cookbook PDFs" },
          ],
        },
        {
          title: "Compare cookbook makers",
          items: [
            { slug: "createmycookbook-alternative", label: "CreateMyCookbook alternative" },
            { slug: "canva-cookbook-alternative", label: "Canva alternative" },
          ],
        },
      ],
    },
    howToHeading: "How the cookbook maker works",
    howTo: [
      {
        name: "Gather your recipes",
        text: "Grandma's handwritten cards, the recipes you saved on Instagram, the food blog you always go back to. Pick the ones that belong in your book.",
      },
      {
        name: "Import them into RecipePrinter",
        text: "Paste a link, upload a photo or screenshot, or bring in recipes from an app like Paprika. We'll handle the formatting.",
      },
      {
        name: "Preview your cookbook for free",
        text: `Page through your own recipes as a cookbook. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design your cookbook",
        text: "Choose a design, create your cover, arrange your chapters and add personal photos and notes. We'll keep the page layouts and numbering in order.",
      },
      {
        name: "Choose how to print it",
        text: "Download a print-ready PDF for your home printer, a local print shop or an online printer like Lulu or Blurb.",
      },
    ],
    featureSections: [
      {
        heading: "From handwritten cards to online favorites",
        image: "addrecipes-cookbook",
        body:
          "RecipePrinter automatically pulls ingredients and instructions from recipe links, handwritten cards, screenshots and recipe apps. Every imported recipe becomes editable, so you can make corrections, add family notes or include your own photos.",
      },
      ...(collectRecipesLive()
        ? [
            {
              heading: "Everyone's recipes, from one link",
              image: "collected-recipes",
              body: "Share a link and your friends and family can send you their recipes. They can take a photo of a handwritten card, paste a link or type it out, no account needed. You choose what goes in your cookbook.",
              afterBody: "Start collecting recipes.",
              links: [
                { phrase: "Start collecting recipes", href: "/collect-recipes" },
                { phrase: "friends and family", href: "/family-recipe-book" },
              ],
            },
          ]
        : []),
      {
        heading: "A cookbook that puts itself together",
        exampleCookbook: true,
        body:
          "Your recipes are automatically arranged into pages, with a cover, table of contents and page numbers. Add recipes, rearrange chapters or make changes without having to redesign the rest of your book.",
      },
      {
        heading: "Make every page your own",
        image: "dedication-page",
        body:
          "Choose from over a dozen cookbook themes, customize colors and fonts, design your cover and personalize each chapter. Add family photos, recipe notes and stories to make your cookbook more than just a collection of recipes.",
      },
      {
        heading: "Choose how your cookbook is printed",
        image: "spiral-and-binder",
        body:
          "From a simple recipe binder to a professionally bound hardcover, download your cookbook as a print-ready PDF in your preferred size. Print at home or choose a printing service that fits your budget, with no additional fees from RecipePrinter for each copy.",
      },
    ],
    faqHeading: "Cookbook maker questions",
    faqs: [
      {
        question: "How much does the cookbook maker cost?",
        answer:
          `RecipePrinter Studio is ${STUDIO_MONTHLY_PRICE} per month and includes everything you need to design and download your cookbooks. You only need to stay subscribed while you're working on your books.`,
      },
      {
        question: "What types of recipes can I import?",
        answer:
          "Import recipes from websites, social media, handwritten cards, photos, screenshots, text and apps like Paprika and CookPilot. Every imported recipe is automatically formatted and fully editable.",
      },
      ...(collectRecipesLive()
        ? [{ question: "Can other people add recipes to my cookbook?", answer: STUDIO_COLLECT_ANSWER }]
        : []),
      {
        question: "How many recipes can I add to my cookbook?",
        answer:
          "Studio includes unlimited recipe imports, so you can create a cookbook with hundreds of recipes without paying per recipe or page.",
      },
      {
        question: "Can I use my own cover and chapter page designs?",
        answer:
          "Yes! You can personalize your cover and chapter pages with your own titles, photos, colors and fonts. You can also upload a complete design as a full-page image.",
      },
      {
        question: "What cookbook sizes and printing formats are available?",
        answer:
          "RecipePrinter provides print-ready PDFs for home printing, recipe binders, spiral-bound books and professional hardcover printing. Choose from available printing presets, including formats for Lulu and Blurb, with separate cover files where required.",
      },
      {
        question: "Does RecipePrinter print and ship cookbooks?",
        answer:
          "RecipePrinter creates the print-ready files so you can choose where and how your cookbook is printed. Print it at home, take it to a local print shop or use an online printing service. You can print as many copies as you like without purchasing each copy through RecipePrinter.",
      },
      {
        question: "What happens to my cookbook if I cancel Studio?",
        answer:
          "Your recipes and cookbooks stay saved, and any PDFs you've downloaded are yours to keep. You can still edit your recipes and use all free features. Resubscribe to Studio whenever you're ready to customize your cookbook or download an updated version.",
      },
    ],
    links: [
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/organize-recipes", label: "Organize recipes" },
      { href: "/recipe-card-printer", label: "Make printable recipe cards" },
      { href: "/print-recipe-from-photo", label: "Print a recipe from a photo" },
    ],
  },
  {
    slug: "how-to-print-a-cookbook",
    opensAs: ["cookbook"],
    copyReviewed: "2026-12-16",
    primaryKeyword: "how to print a cookbook",
    // Facts about each destination come from lib/printDestinations.ts and
    // lib/cookbookPresets.ts (what the export dialog builds) and are phrased
    // from RecipePrinter's side. No bleed or spine numbers. The one printer
    // price is Lulu's "starting at", in the cost section (Amelia,
    // 2026-12-16), with where it came from: recheck it when you edit this.
    secondaryKeywords: [
      "print your own cookbook",
      "print a recipe book",
      "print cookbook PDF",
      "cost to print a cookbook",
    ],
    shortLabel: "A printed cookbook",
    intent: "Organization SEO",
    layout: "guide-first",
    heroImage: "cookbook-cover-wide",
    importSubmitLabel: "Start a cookbook",
    captureHeading: "Start your cookbook",
    title: "How to Print a Cookbook | At Home, Print Shop, Lulu or Blurb",
    description:
      "How to print your own cookbook at home, at a local print shop or with an online book printer like Lulu or Blurb, what it costs, and how to get it ready to print.",
    h1: "How to print a cookbook",
    anchor: "How to print a cookbook",
    lede:
      "You can print your own cookbook at home, at a local print shop or through an online book printer. Whether you're making a copy for yourself or one for everyone in your family, RecipePrinter helps you create a cookbook that's ready to print.",
    // Copy and order are Amelia's, word for word (2026-12-16).
    iconCards: {
      heading: "Where to print your cookbook",
      items: [
        {
          icon: "print",
          title: "At home",
          body: "Print your cookbook PDF at home and keep the pages in a three-ring binder so you can add recipes over time. It's often the cheapest way to print just one copy.",
        },
        {
          icon: "storefront",
          title: "At a local print shop",
          body: "Take your cookbook PDF to a print shop and have it spiral or coil bound so it stays open on the counter while you cook.",
        },
        {
          icon: "globe",
          title: "Through an online book printer",
          body: "Order a professionally printed cookbook from a service like Lulu or Blurb.",
        },
      ],
    },
    plainSections: [
      {
        heading: "How much does it cost to print a cookbook?",
        // Lulu's figures are its own "Starting at" prices for US Letter,
        // 6.86 USD coil and 13.45 USD hardcover, on lulu.com/create/cookbooks
        // (checked 2026-12-16). Lulu sets them: recheck before they go stale.
        // Not ours, so PriceText leaves them in dollars.
        // The worked example is LULU_EXAMPLE_COPY, above.
        paragraphs: [
          "The cost of printing depends on your cookbook's size, page count, paper and binding. Lulu offers spiral-bound cookbooks starting at around $7 and hardcover cookbooks starting at around $14.",
          `With RecipePrinter Studio, all you need are your recipes. We'll build your entire cookbook for you, ready to personalize and print, for just ${STUDIO_MONTHLY_PRICE} a month. You can cancel once you've finished your book.`,
          `Here's an example from Lulu's pricing calculator in December 2026. One copy of a 60-page spiral-bound cookbook, 8.5 × 11 inches, in premium color on 80# coated paper, costs about $${LULU_EXAMPLE_COPY}. Add one month of RecipePrinter Studio and your first copy comes to about $${LULU_EXAMPLE_COPY + Math.round(Number(STUDIO_MONTHLY_PRICE.replace("$", "")))} in US dollars, before shipping and tax. Your cost will be different if you change the size, page count, binding or paper, and shipping depends on where you live.`,
          "Use Lulu's or Blurb's pricing calculator to estimate your printing costs.",
        ],
        // The printers' own calculators, for the cook's own page count.
        links: [
          { phrase: "Lulu's", href: "https://www.lulu.com/pricing" },
          { phrase: "Blurb's pricing calculator", href: "https://www.blurb.com/pricing" },
        ],
      },
      {
        heading: "What to consider before printing your cookbook",
        paragraphs: [],
        // Both sizes are the ones the export makes (lib/cookbookPresets.ts),
        // and the binding-edge inset follows the binding chosen there.
        items: [
          {
            title: "Book size",
            body: "An 8.5 × 11-inch cookbook is great for printing at home or keeping in a binder. An 8 × 10-inch cookbook is a nice option if you want something closer to a traditional cookbook.",
          },
          {
            title: "Binding",
            body: "We love spiral binding for cookbooks because you don't have to hold the pages open while cooking. If you're making a gift, consider a hardcover.",
          },
          {
            title: "Paper",
            body: "Matte paper is easier to read under kitchen lighting, while glossy paper can make your food photos stand out. Consider a slightly thicker paper if you're printing photos on both sides.",
          },
          {
            title: "Page layouts",
            body: "Leave extra space along the binding edge so your recipes aren't difficult to read once the book is bound. RecipePrinter adjusts your page layouts based on how you plan to print your cookbook.",
          },
        ],
      },
      {
        heading: "Make your cookbook with RecipePrinter",
        paragraphs: [
          "All you need are your recipes. RecipePrinter automatically builds your cookbook and takes care of everything from the cover to the page numbers.",
        ],
        cards: [
          {
            heading: "Import your recipes",
            body: "Add recipes from websites, photos, handwritten cards and recipe apps.",
            image: "addrecipes-cookbook",
          },
          {
            heading: "Personalize your cookbook",
            body: "Customize your cover, chapters, designs and page layouts.",
            image: "dedication-page",
          },
          {
            heading: "Get your cookbook ready to print",
            body: "Choose where you're printing and we'll prepare the files for you.",
            image: "spiral-and-binder",
          },
        ],
        cta: true,
        price: true,
      },
    ],
    proofQuoteOnly: true,
    proofAfterPlainSections: true,
    // What a print-ready file looks like, after the things to check before
    // printing.
    exampleCookbookCard: {
      afterPlainSection: "What to consider before printing your cookbook",
      heading: "See a print-ready cookbook",
      body: `Apt 305 Recipes is a real RecipePrinter download: ${EXAMPLE_COOKBOOK.pageCount} US Letter pages, edge to edge, with a cover, contents page and page numbers.`,
    },
    faqHeading: "Questions about printing your own cookbook",
    faqs: [
      {
        question: "Do I need to decide where to print my cookbook before I start?",
        answer:
          "No. You can start putting your recipes together and decide how you'd like to print your cookbook when you're ready.",
      },
      {
        question: "Will I need to format my cookbook for printing myself?",
        answer:
          "RecipePrinter takes care of the page sizes, layouts and binding margins based on your chosen printing method.",
      },
      {
        question: "Can I order my printed cookbook through RecipePrinter?",
        answer:
          "RecipePrinter prepares your cookbook for printing, but you choose where to have it printed. This gives you more control over the cost, quality and type of book you receive.",
      },
      {
        question: "How do I print my cookbook through Lulu or Blurb?",
        answer:
          "Choose your printing service when downloading your cookbook. RecipePrinter prepares the interior pages and cover files you'll need to upload to your printer.",
      },
      {
        question: "How much will my finished cookbook cost?",
        answer: `RecipePrinter Studio is ${STUDIO_MONTHLY_PRICE} per month, plus the cost of printing your book. You can cancel your subscription once you've downloaded your finished cookbook.`,
      },
      {
        question: "Can I print more copies without paying for another subscription?",
        answer:
          "Of course! Once you've downloaded your cookbook, it's yours to keep. Print a copy for yourself now or order more copies for friends and family later.",
      },
      {
        question: "What if I want to add more recipes after I've printed my cookbook?",
        answer:
          "Your cookbook stays saved in RecipePrinter. You can come back whenever you'd like to add recipes or make changes and download a new version with Studio.",
      },
    ],
    links: cookbookLinks("printable-cookbook-pdf", "cookbook-maker", "make-your-own-cookbook", "family-recipe-book", "recipe-book-gift"),
  },
  {
    slug: "printable-cookbook-pdf",
    opensAs: ["cookbook"],
    copyReviewed: "2026-12-21",
    // Export facts come from lib/cookbookPresets.ts (what the download dialog
    // builds), the same source /how-to-print-a-cookbook is written from. No
    // print-shop prices: those are the shops' to set. Where to print and
    // binding detail live on /how-to-print-a-cookbook, not here.
    primaryKeyword: "printable cookbook PDF",
    secondaryKeywords: [
      "cookbook PDF maker",
      "create your own cookbook PDF",
      "printable recipe book maker",
      "make a cookbook from your own recipes",
      "cookbook PDF",
      "print a cookbook anywhere",
      "print a cookbook at a copy shop",
      "print a cookbook at home",
      "cookbook PDF to print",
    ],
    shortLabel: "A cookbook PDF",
    intent: "Organization SEO",
    layout: "capture-first",
    // The book and the files it was printed from, until there's a photo of
    // the printed book beside its PDF on a screen.
    heroImage: "print-cookbook",
    // Straight from the hero into the steps: no "Why RecipePrinter" reasons
    // or customer quote (Amelia, 2026-12-21).
    noProof: true,
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    title: "Create a Printable Cookbook PDF | RecipePrinter",
    description:
      "Turn your own recipes into a printable cookbook PDF. RecipePrinter automatically imports and formats your recipes. Preview your cookbook for free.",
    h1: "Create your own printable cookbook PDF",
    anchor: "Make a printable cookbook PDF",
    lede:
      "RecipePrinter automatically imports and formats your recipes into a cookbook you can personalize. Download your finished cookbook as a PDF that's yours to keep and print as often as you like.",
    howToHeading: "How to make a printable cookbook PDF",
    howTo: [
      {
        name: "Gather your recipes",
        text: "Choose the recipes you want in your book, from websites, handwritten cards, screenshots or recipe apps.",
      },
      {
        name: "Import them into RecipePrinter",
        text: "Paste recipe links, upload photos or screenshots, or import recipes from apps like Paprika.",
      },
      {
        name: "Preview your cookbook for free",
        text: `See your own recipes laid out as cookbook pages. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design your cookbook",
        text: "Choose your design, customize your cover and organize your recipes into chapters.",
      },
      {
        name: "Download your PDF and print it",
        text: "Choose the PDF that fits how you're printing: at home, at a print shop or through an online printer like Lulu or Blurb.",
      },
    ],
    featureSections: [
      {
        heading: "Your entire cookbook, ready to print",
        body:
          "From the cover and chapter dividers to the table of contents and page numbers, RecipePrinter formats your entire cookbook for you.",
        exampleCookbook: true,
      },
      {
        heading: "Choose how you want to print",
        body:
          "Download your cookbook as a standard letter-size PDF for home printing, or choose a book size and binding style for professional printing. RecipePrinter prepares the files for you.",
        links: [{ phrase: "professional printing", href: "/how-to-print-a-cookbook" }],
        image: "spiral-and-binder",
        imageAlt: "A family cookbook printed two ways: spiral-bound from a print shop, and printed at home in a 3-ring binder.",
      },
      {
        heading: "Make it once, print it whenever you like",
        body:
          "Your downloaded PDF is yours to keep. Print copies for yourself, share them with family or reprint your cookbook whenever you need another copy without paying RecipePrinter again.",
        image: "cookbook-cover-wide",
      },
    ],
    faqHeading: "Questions about printable cookbook PDFs",
    faqs: [
      {
        question: "Can I create a cookbook PDF for free?",
        answer: `You can import recipes and preview your cookbook for free. RecipePrinter Studio costs ${STUDIO_MONTHLY_PRICE} a month and includes unlimited cookbook creation, ${whenCollecting("a link to collect recipes from everyone, ")}customization and PDF downloads. ${STUDIO_ANY_SIZE_SENTENCE} ${STUDIO_MONTHLY_NOTE}`,
      },
      {
        question: "What size is the cookbook PDF?",
        answer:
          "Choose a page size and binding option to suit your printer, including standard US Letter for printing at home or at a print shop.",
      },
      {
        question: "Can I send my cookbook PDF to a printing company?",
        answer:
          "Yes. Download your cookbook and upload it to your preferred printing service. You'll pay them directly for the physical printing.",
      },
      {
        question: "Can I print more copies after canceling Studio?",
        answer: "Yes. Any PDFs you've already downloaded are yours to keep and print as often as you like.",
      },
      {
        question: "Can I update my cookbook and download it again?",
        answer:
          "Yes. Your cookbooks stay saved, and you can download updated versions whenever you have an active Studio subscription.",
      },
    ],
    links: cookbookLinks("how-to-print-a-cookbook", "cookbook-maker", "make-your-own-cookbook", "paprika-to-cookbook", "family-recipe-book"),
  },
  {
    slug: "handwritten-recipes-to-cookbook",
    opensAs: ["cookbook"],
    copyReviewed: "2026-12-21",
    primaryKeyword: "turn handwritten recipes into a cookbook",
    secondaryKeywords: [
      "handwritten recipe cookbook",
      "family recipe cookbook",
      "digitize handwritten recipes for cookbook",
      "old recipe cards into cookbook",
      "make a cookbook from recipe cards",
      "preserve family recipes in a cookbook",
      "handwritten family recipe book",
      "recipe card cookbook",
      "family cookbook from handwritten recipes",
      "scan recipes into a cookbook",
      "make a cookbook from photos of recipes",
      "recipe scanner for cookbook",
    ],
    shortLabel: "Handwritten recipe cookbook",
    intent: "Preservation and Gift SEO",
    layout: "capture-first",
    // Where they'll end up, not where they start: the card lying on the
    // cookbook page printed from it.
    heroImage: "handwritten-to-printed-hero",
    heroImageAlt:
      "A handwritten recipe card for Matthew's Oatmeal Cookies beside the spiral-bound cookbook page RecipePrinter made from it, with a photo of the card on the facing page.",
    // Straight from the hero into the steps: no "Why RecipePrinter" reasons
    // or customer quote (Amelia, 2026-12-21).
    noProof: true,
    importPlaceholder:
      "Upload a photo or scan of a handwritten recipe card. Add the front and back together if the recipe continues onto both sides.",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    title: "Scan Handwritten Recipes Into a Cookbook | RecipePrinter",
    description:
      "Turn handwritten recipe cards, notebooks and old recipes into a personalized cookbook. Automatically import your recipes and preview your cookbook for free.",
    h1: "Turn handwritten recipes into a cookbook",
    lede:
      "Photograph or scan your handwritten recipe cards, notebooks and old recipe pages. RecipePrinter automatically turns them into editable recipes and lays out a cookbook you can personalize and print.",
    howToHeading: "How to turn handwritten recipes into a cookbook",
    howTo: [
      {
        name: "Photograph or scan your recipes",
        text: "Take clear photos of your handwritten cards, notebooks or old recipe pages.",
      },
      {
        name: "Import them into RecipePrinter",
        text: "Upload your photos and RecipePrinter automatically turns them into editable recipes you can review.",
      },
      {
        name: "Preview your cookbook for free",
        text: `See those handwritten recipes as cookbook pages. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design your cookbook",
        text: "Choose your design, customize your cover and organize your recipes into chapters.",
      },
      {
        name: "Choose how to print it",
        text: "Download a print-ready PDF and print copies at home, at a print shop or through an online printer.",
      },
    ],
    featureSections: [
      {
        heading: "Keep their handwriting in the book",
        body:
          "Include photos of the original recipe cards alongside readable ingredients and instructions, so the little notes and familiar handwriting aren't lost.",
        image: "handwritten-card-in-book",
        imageAlt:
          "A family cookbook open to Mom's McCoy's Chocolate Cake, with a photo of the handwritten recipe card facing the typed recipe and the original card beside the book.",
      },
      {
        heading: "All those years of recipes in one book",
        body:
          "Bring together family recipes from different generations, including handwritten cards, old notebooks, magazine clippings and online favorites. RecipePrinter handles the formatting, page layouts, table of contents and page numbers.",
        image: "cookbook-contents",
        imageAlt: "A cookbook's contents page listing Breads, Mains and Desserts with page numbers, beside the chapter list being reordered.",
      },
      {
        heading: "Give everyone a copy",
        body:
          "Download your finished cookbook as a PDF and print as many copies as you like at home or through your preferred printing service.",
        image: "spiral-and-binder",
        imageAlt: "Two printed family cookbooks with photo collage covers, one spiral-bound and one in a 3-ring binder.",
      },
    ],
    faqHeading: "Handwritten recipe cookbook questions",
    faqs: [
      {
        question: "Can RecipePrinter read cursive handwriting?",
        answer:
          "Yes. RecipePrinter can read handwritten recipes, including cursive. You can review and correct any unclear words or measurements before printing.",
      },
      {
        question: "Do I need a scanner?",
        answer:
          "No. Photos taken with your phone work well. Use good lighting and make sure the entire recipe is visible.",
      },
      {
        question: "Can I keep the original handwriting in my cookbook?",
        answer: "Yes. You can include a photo of the original card alongside the typed recipe.",
      },
      {
        question: "Can I include recipes from other sources?",
        answer:
          "Yes. Add recipes from websites, social media, screenshots, printed recipe pages and supported recipe apps alongside your handwritten recipes.",
      },
      {
        question: "How much does it cost to make a cookbook?",
        answer: `You can preview your cookbook for free. RecipePrinter Studio is ${STUDIO_MONTHLY_PRICE} a month and includes ${STUDIO_COST_INCLUDES_PHRASE}. ${STUDIO_ANY_SIZE_SENTENCE} ${STUDIO_MONTHLY_NOTE}`,
      },
      {
        question: "Does RecipePrinter print and ship my cookbook?",
        answer:
          "RecipePrinter creates the print-ready PDF. You can print it at home or order copies through a printing service, paying them directly for printing.",
      },
    ],
    links: cookbookLinks("digitize-recipe-cards", "preserve-family-recipes", "family-recipe-book", "cookbook-maker", "make-your-own-cookbook", "bridal-shower-recipe-book"),
  },
  {
    // The book, not the page. /print-paprika-recipes owns printing one recipe
    // or a stack of cards from a Paprika export; this page owns the cookbook,
    // and the two link to each other instead of making the same argument.
    // Import facts (file type, Settings → Export Recipes, which fields come
    // over, read in the browser) come from that page and lib/paprikaImport.ts.
    // Photos: a Paprika photo is the cook's own, so a book shows it without
    // `websitePhotos` (lib/bookPhotos.ts).
    slug: "paprika-to-cookbook",
    opensAs: ["cookbook"],
    primaryKeyword: "make a cookbook from Paprika recipes",
    secondaryKeywords: [
      "Paprika cookbook",
      "Paprika recipes to cookbook",
      "print Paprika cookbook",
      "Paprika recipe book",
      "Paprika cookbook PDF",
      "turn Paprika recipes into a book",
      "family cookbook from Paprika",
    ],
    shortLabel: "From Paprika",
    intent: "Organization SEO",
    // Someone who searched this already has the recipes and wants to start.
    layout: "capture-first",
    heroImage: "cookbook-cover-wide",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    // Every start button's new book gets the usual welcome, its last step
    // open on the Paprika export with no other app in it.
    cookbookStartQuery: "?add=paprika",
    proofQuoteOnly: true,
    proofAfterFeatures: true,
    guideStepsAfterFeatures: true,
    title: "Make a Cookbook from Your Paprika Recipes | RecipePrinter",
    description:
      "Turn your Paprika recipe collection into a personalized printed cookbook. Automatically import your recipes and photos, customize your book and download a print-ready PDF.",
    h1: "Make a cookbook from your Paprika recipes",
    anchor: "Make a cookbook from Paprika recipes",
    lede:
      "Turn hundreds of Paprika recipes into your own personalized cookbook. RecipePrinter automatically imports your recipes and takes care of the page layouts for you.",
    howToHeading: "How to turn Paprika recipes into a cookbook",
    howTo: [
      {
        name: "Export your recipes from Paprika",
        text: "Export your Paprika collection using the instructions below.",
      },
      {
        name: "Import them into RecipePrinter",
        text: "Upload your file and choose which recipes to include in your cookbook.",
      },
      {
        name: "Preview your cookbook for free",
        text: `See your Paprika recipes as cookbook pages. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design your cookbook",
        text: "Choose a design, customize your cover and organize your recipes into chapters.",
      },
      {
        name: "Choose how to print it",
        text: "Download a print-ready PDF and print it at home, at a print shop or through an online printer.",
      },
    ],
    // The steps are shared with the app's own "How to export" help and the
    // both Paprika pages' how-to steps (lib/paprikaExportSteps.ts).
    guideSteps: {
      id: "export-from-paprika",
      heading: "How to export your recipes from Paprika",
      intro:
        "RecipePrinter imports your Paprika export directly, so you don't need to convert your files or transfer recipes individually.",
      groups: PAPRIKA_EXPORT_GROUPS.map((group) => ({ title: group.title, steps: [...group.steps] })),
    },
    featureSections: [
      {
        heading: "Bring your favorite recipes with you",
        image: "paprika-import",
        imageAlt:
          "A Paprika recipe export opened in RecipePrinter, with its recipes listed and ready to select and add to a cookbook.",
        body:
          "Bring over your Paprika recipes along with their photos, categories, notes and recipe details. Choose which recipes to include and edit them directly in your cookbook.",
      },
      {
        heading: "Your recipes are already written. We'll do the rest.",
        image: "cookbook-contents",
        body:
          "RecipePrinter automatically lays out your recipes and creates your table of contents and page numbers, saving you hours of work even with a large recipe collection.",
      },
      {
        heading: "Make a cookbook that feels like yours",
        image: "dedication-page",
        body:
          "Organize recipes into chapters, choose from different designs and create a personalized cover. You can even add handwritten family recipes or recipes you haven't saved in Paprika yet.",
      },
      {
        heading: "Give your favorite recipes a place in your kitchen",
        image: "bound-cookbook",
        body:
          "There's something nice about having a cookbook filled with recipes you already know and love. Keep using Paprika as you always have and make a printed cookbook of the recipes you come back to most.",
      },
    ],
    faqHeading: "Questions about making a cookbook from Paprika",
    faqs: [
      {
        question: "Can I import all my Paprika recipes at once?",
        answer:
          "Yes! Export your Paprika recipe collection as a .paprikarecipes file and upload it to RecipePrinter. You can then choose which recipes you'd like to include in your cookbook.",
      },
      {
        question: "Will my recipe photos, categories and notes transfer?",
        answer:
          "Yes. RecipePrinter imports your saved recipe photos, categories, ingredients, instructions, cooking times, servings, sources and notes.",
      },
      {
        question: "Will this change my recipes in Paprika?",
        answer: "No. RecipePrinter imports a copy of your recipes. Your original Paprika collection stays untouched.",
      },
      {
        question: "Do I have to include every recipe in my cookbook?",
        answer: "No. You can select your favorite recipes or create separate cookbooks for different categories of recipes.",
      },
      {
        question: "Can I add recipes that aren't in Paprika?",
        answer:
          "Yes! You can also import recipes from websites, social media, screenshots, photos and handwritten recipe cards to the same cookbook.",
      },
      {
        question: "How much does it cost to make a cookbook?",
        answer: `RecipePrinter Studio costs ${STUDIO_MONTHLY_PRICE} per month and includes everything you need to create and design your cookbooks${whenCollecting(", with one link to collect recipes from everyone")}. You only need to subscribe for as long as you're working on your cookbook.`,
      },
      {
        question: "Where can I get my cookbook printed?",
        answer:
          "You can print your cookbook at home, take it to a local print shop or use an online book printing service. RecipePrinter provides the print-ready PDF.",
        links: [{ href: "/how-to-print-a-cookbook", label: "How to print a cookbook" }],
      },
      {
        question: "Can I print individual Paprika recipes instead?",
        answer:
          "Yes! You can also use RecipePrinter to print individual Paprika recipes as full pages or 4×6 recipe cards.",
        links: [{ href: "/print-paprika-recipes", label: "Print Paprika recipes" }],
      },
    ],
    links: [
      { href: "/print-paprika-recipes", label: "Print Paprika recipes" },
      ...cookbookLinks("cookbook-maker", "make-your-own-cookbook", "printable-cookbook-pdf", "how-to-print-a-cookbook", "family-recipe-book"),
    ],
  },
  {
    slug: "recipe-book-gift",
    opensAs: ["cookbook", "gift"],
    copyReviewed: "2026-10-02",
    primaryKeyword: "recipe book gift",
    secondaryKeywords: [
      "recipe book gift ideas",
      "personalized recipe book gift",
      "cookbook gift",
      "custom recipe book gift",
      // From /homemade-cookbook-gift, folded in here 2026-12-19: Google
      // ranked the two pages for the same gift searches.
      "homemade cookbook gift",
      "DIY cookbook gift",
    ],
    shortLabel: "A recipe book gift",
    intent: "Preservation and Gift SEO",
    layout: "capture-first",
    // Not `printed-cookbook` (/make-your-own-cookbook): the dedication is
    // what makes it a gift.
    heroImage: "dedication-page",
    heroImageAlt: "A printed recipe book open to its dedication page, made as a gift.",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    proofQuoteOnly: true,
    // A real gift cookbook, right after "Print and give".
    exampleCookbookCard: {
      afterHowTo: true,
      heading: "See a cookbook made as a gift",
      body: `Apt 305 Recipes was made for a set of roommates: ${EXAMPLE_COOKBOOK.recipeCount} recipes they cooked together, in ${EXAMPLE_COOKBOOK.chapterCount} chapters, with a dedication and photos from their nights in.`,
    },
    title: "Personalized Recipe Book Gift Ideas | RecipePrinter",
    description:
      "Create a personalized recipe book gift for a friend, family member or special occasion. Automatically import recipes, customize your cookbook and print it.",
    h1: "Personalized recipe book gift ideas",
    anchor: "Personalized recipe book gift",
    lede:
      "Give someone a cookbook filled with recipes that mean something to them. From family favorites to meals shared with friends, RecipePrinter automatically turns your recipes into a cookbook you can personalize and print.",
    occasions: {
      heading: "A cookbook for every occasion",
      // The closest photos we have; none shows the occasion itself yet.
      items: [
        {
          heading: "For parents and grandparents",
          body: "Bring generations of favorite recipes together in a family cookbook everyone can have a copy of.",
          image: "handwritten-card",
          links: [{ phrase: "family cookbook", href: "/family-recipe-book" }],
        },
        {
          heading: "For friends and roommates",
          body: `Collect the meals you've made together, late-night favorites and recipes that remind you of each other.${whenCollecting(" Send one link and everyone can add theirs.")}`,
          image: "spiral-and-binder",
        },
        {
          heading: "For a first home or apartment",
          body: "Send them off with their favorite meals, easy dinners and recipes they'll want to make again.",
          image: "bound-cookbook",
        },
        {
          heading: "For weddings and bridal showers",
          body: "Gather favorite recipes from friends and family into a bridal shower recipe book for the couple to enjoy together.",
          image: "binder-dedication",
          links: [{ phrase: "bridal shower recipe book", href: "/bridal-shower-recipe-book" }],
        },
      ],
    },
    howToHeading: "How to make a personalized recipe book gift",
    howTo: [
      {
        name: "Gather recipes they'll love",
        text: "Think favorite meals, recipes you've made together or dishes you know they'll enjoy.",
      },
      {
        name: "Import them into RecipePrinter",
        text: "Add links, photos, screenshots or handwritten cards, and we'll format them.",
      },
      {
        name: "Preview your gift for free",
        text: `See the recipes you picked as cookbook pages. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design it for them",
        text: "Choose a design, create a custom cover and add photos, a dedication or memories.",
      },
      {
        name: "Choose how to print and give it",
        text: "Download a print-ready PDF, print it at home or have it professionally printed, then wrap it up.",
      },
    ],
    giveWays: true,
    faqHeading: "Recipe book gift questions",
    faqs: [
      {
        question: "How do I make a personalized recipe book as a gift?",
        answer:
          "Start by gathering recipes you'd like to include. RecipePrinter automatically imports your recipes, formats the pages and builds your cookbook. Personalize it with your own cover, chapters, photos and dedications before downloading it to print.",
      },
      {
        question: "What recipes should I include in a cookbook gift?",
        answer:
          "Include their favorite meals, recipes you've made together, dishes they grew up eating or new recipes you think they'd enjoy. You can also build a cookbook around a particular occasion, like moving into a first apartment or getting married.",
      },
      {
        question: "Can I collect recipes from other people?",
        answer:
          whenCollecting(
            STUDIO_COLLECT_ANSWER,
            "Absolutely! Ask friends and family to send you recipe links, photos, screenshots or handwritten recipes. They don't need a RecipePrinter account or have to type anything into a template.",
          ),
        links: [
          { href: "/family-recipe-book", label: "Create a family recipe book" },
          { href: "/handwritten-recipes-to-cookbook", label: "Turn handwritten recipes into a cookbook" },
        ],
      },
      {
        question: "How much does it cost to make a personalized recipe book?",
        answer:
          `RecipePrinter Studio is ${STUDIO_MONTHLY_PRICE} per month and includes unlimited recipe imports, full cookbook customization and PDF downloads. You can cancel once you've finished your cookbook and print as many copies as you'd like.`,
      },
      {
        question: "How long does it take to make a recipe book?",
        answer:
          "RecipePrinter handles the recipe formatting and page layouts automatically, so you can spend your time choosing recipes and personalizing your book. Smaller cookbooks can be created in a single sitting, depending on how much customization you'd like to do.",
      },
      {
        question: "When should I start making a cookbook gift?",
        answer:
          "A few weeks ahead is comfortable. Gathering recipes from family usually takes the longest, and a print shop needs time to print, bind and ship, so check their turnaround before the date. If time runs short, print a copy at home for the day and order the bound version after.",
      },
      {
        question: "Where can I get my recipe book printed?",
        answer:
          "Download your finished cookbook as a print-ready PDF. You can print it at home, have it spiral-bound at a print shop or order professionally printed hardcover or paperback copies through an online printing service.",
        links: [{ href: "/how-to-print-a-cookbook", label: "How to print a cookbook" }],
      },
      {
        question: "Can I print more than one copy?",
        answer:
          "Yes! Once you've downloaded your cookbook, you can print as many copies as you'd like without paying RecipePrinter for each copy. You can also share the PDF as a digital gift.",
      },
      {
        question: "What if they'd rather make their own cookbook?",
        answer:
          `For ${GIFT_COOKBOOK_PRICE}, Gift a Cookbook gives them two months of RecipePrinter Studio so they can create their own personalized cookbook. There's no subscription to renew, and you can print the gift card or send it digitally.`,
        links: [{ href: "/gift-for-someone-who-loves-to-cook", label: "Gift for someone who loves to cook" }],
      },
    ],
    links: [...cookbookLinks("christmas-recipe-book", "bridal-shower-recipe-book", "family-recipe-book", "cookbook-maker"), { href: "/gift-for-someone-who-loves-to-cook", label: "Gift for someone who loves to cook" }],
  },
  {
    slug: "christmas-recipe-book",
    opensAs: ["cookbook", "gift"],
    copyReviewed: "2026-10-02",
    primaryKeyword: "Christmas recipe book",
    secondaryKeywords: [
      "Christmas cookbook gift",
      "holiday cookbook",
      "cookbook Christmas gift",
      "recipe book for Christmas",
    ],
    shortLabel: "A Christmas recipe book",
    intent: "Preservation and Gift SEO",
    layout: "capture-first",
    heroImage: "bound-cookbook",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    heroImportTypes: true,
    proofQuoteOnly: true,
    title: "Make a Personalized Christmas Recipe Book | RecipePrinter",
    description:
      "Turn your favorite recipes into a personalized Christmas gift. RecipePrinter automatically imports and formats your recipes into a cookbook you can design and print.",
    h1: "Make a Christmas recipe book",
    lede:
      "Turn your favorite recipes into a personalized Christmas gift. RecipePrinter automatically imports your recipes and builds your cookbook, ready for you to customize and print.",
    howToHeading: "How to make a Christmas recipe book",
    howTo: [
      {
        name: "Gather your favorite recipes",
        text: `The cookies everyone asks for, the Christmas dinner sides, the handwritten card that comes out every December.${whenCollecting(" Share one link and the whole family can add theirs.")}`,
      },
      {
        name: "Import them into RecipePrinter",
        text: "Add links or photos and we'll handle the formatting.",
      },
      {
        name: "Preview your cookbook for free",
        text: `See your recipes as cookbook pages. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design your Christmas cookbook",
        text: "Create your cover, write a dedication and make chapters around holiday traditions. Add photos, notes or the memories behind the recipes.",
      },
      {
        name: "Print, wrap and give",
        text: "Download a print-ready PDF, then print it at home or have it professionally printed.",
      },
    ],
    giveWays: true,
    featureSections: [
      {
        heading: "Bring all their favorite recipes together",
        image: "handwritten-card",
        body:
          "From handwritten recipe cards to favorite recipes saved on Instagram, import recipes from anywhere without having to retype or format them yourself.",
      },
      {
        heading: "Make it a gift that's uniquely theirs",
        image: "dedication-page",
        body:
          "Create a custom cover, organize recipes into chapters and add personal photos, dedications and memories. Make a cookbook that reflects the person you're giving it to.",
      },
      {
        heading: "A homemade gift without weeks of work",
        image: "spiral-and-binder",
        body:
          "RecipePrinter automatically creates your recipe pages, table of contents and page numbers. Download your finished cookbook as a PDF and print it at home or have it professionally printed.",
      },
    ],
    faqHeading: "Christmas recipe book questions",
    faqs: [
      {
        question: "Is it too late to make a cookbook for Christmas?",
        answer:
          "No. You can make it in an afternoon and print it the same day. RecipePrinter imports your recipes and lays out every page for you, so there's no typing or formatting. Download the PDF and print it at home or at a local print shop, with no shipping to wait for.",
      },
      {
        question: "Can I include handwritten recipes?",
        answer:
          "Yes! Ask family or friends to send photos of their recipe cards, cookbook pages or handwritten notes. RecipePrinter automatically imports and formats them into editable recipes.",
        links: [
          { href: "/handwritten-recipes-to-cookbook", label: "Turn handwritten recipes into a cookbook" },
        ],
      },
      {
        question: "How much does it cost to make a Christmas cookbook?",
        answer:
          `RecipePrinter Studio is ${STUDIO_MONTHLY_PRICE}/month and includes ${STUDIO_COST_INCLUDES_PHRASE}. You only need to stay subscribed while you're working on your books. Printing costs are separate.`,
      },
      {
        question: "Can I print multiple copies to give as Christmas gifts?",
        answer:
          "Yes! Once you've downloaded your cookbook, you can print as many copies as you'd like without paying RecipePrinter for each copy.",
      },
      {
        question: "Can I add more recipes after Christmas?",
        answer:
          "Absolutely! Your recipes and cookbooks stay saved, even after you cancel Studio. You can continue editing your recipes and resubscribe whenever you're ready to update your cookbook design or download a new copy.",
      },
      {
        question: "Can I give someone RecipePrinter as a Christmas gift?",
        answer:
          "Yes! Give them access to RecipePrinter so they can create their own cookbook. You'll receive a printable gift card, making it a great last-minute Christmas gift.",
        links: [{ href: "/gift-for-someone-who-loves-to-cook", label: "Gift for someone who loves to cook" }],
      },
    ],
    links: [...cookbookLinks("recipe-book-gift", "family-recipe-book", "cookbook-maker", "how-to-print-a-cookbook"), { href: "/gift-for-someone-who-loves-to-cook", label: "Gift for someone who loves to cook" }],
  },
  {
    slug: "bridal-shower-recipe-book",
    opensAs: ["cookbook"],
    primaryKeyword: "bridal shower recipe book",
    // Not "turn handwritten recipes into a cookbook": that is
    // /handwritten-recipes-to-cookbook's primary, linked from here instead.
    secondaryKeywords: [
      "bridal shower recipe cards",
      "recipe card bridal shower",
      "recipe shower",
      "wedding recipe book",
      "recipe book gift for bride",
    ],
    shortLabel: "A bridal shower recipe book",
    intent: "Preservation and Gift SEO",
    layout: "capture-first",
    heroImage: "handwritten-card",
    heroImageAlt:
      "A handwritten recipe card in cursive beside an open recipe box, the kind of card guests fill in at a bridal shower.",
    importSubmitLabel: "Start a cookbook",
    importHint: whenCollecting(COLLECT_PLAN_SENTENCE, "Preview your cookbook for free."),
    cookbookStartQuery: whenCollecting(COLLECT_START_QUERY) || undefined,
    proofQuoteOnly: true,
    title: whenCollecting(
      "Bridal Shower Recipe Book | Collect Recipes From Guests",
      "Bridal Shower Recipe Book | Turn Recipe Cards Into a Cookbook",
    ),
    description: whenCollecting(
      "Put one link in the invitation and guests can send a favorite recipe from their phone. Turn them into a bridal shower recipe book the couple can keep.",
      "Collect recipe cards from bridal shower guests, turn handwritten recipes into editable text, and create a finished recipe book for the couple.",
    ),
    h1: whenCollecting(
      "Make a bridal shower recipe book with your guests' favorite recipes",
      "Turn bridal shower recipe cards into a recipe book",
    ),
    breadcrumbLabel: whenCollecting("Bridal shower recipe book") || undefined,
    anchor: "Bridal shower recipe book",
    lede: whenCollecting(
      "Add a link to the invitation and guests can send their recipe before the shower. Prefer recipe cards? Take a photo of each one afterward. Either way, the couple has a recipe book to keep.",
      "Ask each guest to bring a favorite recipe to the bridal shower. Afterward, photograph the cards and turn them into a finished recipe book for the couple to keep.",
    ),
    howToHeading: "How to make a bridal shower recipe book",
    howTo: [
      {
        name: "Collect a recipe from every guest",
        text: `Ask guests to bring a favorite recipe on a card, printed sheet or handwritten note. You can also have blank recipe cards ready at the shower${whenCollecting(", or put a link in the invitation so they can send theirs from their phone")}.`,
      },
      {
        name: "Import them into RecipePrinter",
        text: "Take a clear photo of each card after the shower. Add one card at a time, front and back together. RecipePrinter reads the handwriting and types up each recipe for you to review.",
      },
      {
        name: "Preview the book for free",
        text: `See the guests' recipes as cookbook pages. ${COOKBOOK_PREVIEW_STEP}`,
      },
      {
        name: "Design it for the couple",
        text: "Add a cover with their names and wedding date, write a short dedication and organize the recipes into chapters.",
      },
      {
        name: "Choose how to print and give it",
        text: "Download a print-ready PDF and print it at home or with the printer of your choice. If more recipes come in later, add them and download it again.",
      },
    ],
    featureSections: [
      {
        heading: "Handwriting becomes a typed recipe",
        body:
          "Every guest writes differently. RecipePrinter can turn handwritten recipes into clean, editable text, so you don't have to retype every ingredient and step yourself.",
        afterBody:
          "Read it through with the original card beside you, and change anything you want right on the page.",
        links: [{ phrase: "handwritten recipes", href: "/handwritten-recipes-to-cookbook" }],
        image: "handwritten-to-printed",
      },
      {
        heading: "A cookbook made for the two of them",
        image: "bound-cookbook",
        body:
          "Make the finished book feel like theirs. Add the couple's names and wedding date to the cover, include a note from the hosts, and organize recipes into chapters like breakfasts, dinners, desserts, or family favorites.",
        afterBody: [
          "If it fits the shower, give each side of the family its own section of the wedding recipe book.",
          `Add recipes as they arrive. RecipePrinter Studio lets you download it, and you can keep editing, so recipes that arrive late can still go in.`,
        ],
      },
      {
        heading: "Give the book, the cards, or both",
        image: "card-in-box",
        body:
          "The finished cookbook can be the main gift, while the original recipe cards stay with the couple for the kitchen.",
        afterBody: [
          "You can also print matching 4×6 recipe cards and give both: a cookbook for the shelf and cards for everyday cooking.",
          "4×6 recipe cards need RecipePrinter Pro.",
        ],
      },
    ],
    plainSections: [
      {
        heading: "Already have the recipe cards from a shower or wedding?",
        paragraphs: [
          "A box of recipe cards from a shower or wedding can still become a book, months or years later. Take a photo of each card and RecipePrinter turns it into a clean recipe you can check against the card. Sort them into chapters and put the couple's names on the cover, and the cards become a cookbook they can cook from.",
        ],
      },
    ],
    faqHeading: "Bridal shower recipe book questions",
    faqs: [
      {
        question: "How do I collect recipes from guests?",
        answer:
          whenCollecting(
            "Put one link in the invitation. With Studio, each guest opens it and sends a photo, a link or a recipe they type out, no account needed, and every recipe arrives with their name on it. You can still set out blank recipe cards at the shower and photograph them afterward.",
            "Ask guests to bring a favorite recipe on a recipe card, printed sheet, or handwritten note. You can also include a blank recipe card with the invitation or set cards out at the shower. Guests who can't come can send a photo, a link, or the recipe typed in a message.",
          ),
      },
      ...(collectRecipesLive()
        ? [
            {
              question: "What should I write on the invitation?",
              answer:
                "Keep it short: \"We're making a recipe book for Maya! Please send us one of your favorite recipes by April 10.\" Add your link underneath, and ask for recipes a week or two before the shower so you have time to print the book.",
            },
          ]
        : []),
      {
        question: "Can I make the book after the shower is over?",
        answer:
          "Yes. Collect the recipe cards at the shower, photograph them afterward, and build the cookbook whenever you're ready. You can also add recipes later if someone sends theirs after the shower.",
      },
      {
        question: "What if I can't read a guest's handwriting?",
        answer:
          "RecipePrinter reads handwritten recipes and types them up for you. Check each one against the card and change anything you want before adding it to the book. If a note leaves you wondering, ask the guest.",
        links: [
          { href: "/handwritten-recipes-to-cookbook", label: "Turn handwritten recipes into a cookbook" },
        ],
      },
      {
        question: "Does RecipePrinter print and ship the book?",
        answer:
          "RecipePrinter doesn't print or ship books. It makes the print-ready files, and you choose who prints them: at home, or with a print service that binds the book and ships it to you. A copy for the couple and one for each family costs only the printing.",
        links: [{ href: "/how-to-print-a-cookbook", label: "How to print a cookbook" }],
      },
      {
        question: "How much does it cost?",
        answer: `Designing and downloading your cookbook is RecipePrinter Studio, ${STUDIO_MONTHLY_PRICE} a month. ${STUDIO_ANY_SIZE_SENTENCE} ${STUDIO_MONTHLY_NOTE} Printing and binding are paid to your printer.`,
      },
      {
        question: "Can I give everyone at the shower a copy?",
        answer:
          "Yes. Once you've downloaded the cookbook PDF, you can print it as many times as you like to give to family and friends.",
      },
      {
        question: "Can I use my own cover or chapter page designs?",
        answer:
          "Yes. If you've designed your own cover or chapter pages, save each one as an image, upload it as that page's photo, and delete the words on the page. Your design fills the whole page, with nothing printed over it.",
      },
    ],
    links: cookbookLinks(
      ...(collectRecipesLive() ? (["family-recipe-book", "collect-recipes"] as const) : []),
      "recipe-book-gift",
      "handwritten-recipes-to-cookbook",
      "digitize-recipe-cards",
      "cookbook-maker",
    ),
  },
  {
    // Giving RecipePrinter itself (a gift card), not making a cookbook as a
    // gift (/recipe-book-gift).
    // The head searches ("gift for mom who loves to cook") belong to big
    // publishers' gift guides; this page wins on the angle none of them
    // has, the cook's own recipes, and on "cookbook gift card", which almost
    // nobody sells (Amelia, 2026-12-02).
    slug: "gift-for-someone-who-loves-to-cook",
    opensAs: ["gift"],
    primaryKeyword: "gift for someone who loves to cook",
    secondaryKeywords: [
      "gift for mom who loves to cook",
      "gift for grandma who loves to cook",
      "sentimental gift for someone who loves to cook",
      "cookbook gift card",
      "last minute gift for someone who loves to cook",
    ],
    shortLabel: "A gift for a cook",
    intent: "Preservation and Gift SEO",
    layout: "capture-first",
    cta: { label: "Gift RecipePrinter", href: "/gift" },
    heroGiftCard: { to: "Mom", design: "heirloom" },
    title: "Gift for Mom, Grandma or Anyone Who Loves to Cook | RecipePrinter",
    description:
      "Give the cook in your life a cookbook to fill with their own favorite recipes, or a year of 4×6 recipe cards. The gift card is ready to print or text the moment you pay.",
    h1: "A gift for someone who loves to cook",
    breadcrumbLabel: "Gift for a cook",
    lede:
      "Give them the cookbook they've always meant to make. A RecipePrinter gift card lets them gather their favorite recipes from wherever they keep them (recipe sites, apps, photos, handwritten cards) into a cookbook to print and keep, or into recipe cards for the box by the stove.",
    answerList: {
      heading: "Two gifts to choose from",
      intro: "Each is paid once, with nothing to renew, and they redeem it without entering any payment details.",
      items: [
        {
          lead: "Gift a Cookbook.",
          text: "Two months to make as many cookbooks as they like, each with its own cover, chapters and dedication, ready to print. One for the family, one for the holidays, one for a friend.",
        },
        {
          lead: "Gift a Year of Pro.",
          text: "4×6 recipe cards, every premium theme and unlimited recipe imports, so they can give each favorite a card of its own.",
        },
      ],
      outro: `Gift a Cookbook is ${GIFT_COOKBOOK_PRICE} and Gift a Year of Pro is ${PRO_ANNUAL_PRICE}. Gift cards never expire, so they can redeem theirs whenever they're ready.`,
    },
    howToHeading: "How giving RecipePrinter works",
    howTo: [
      {
        name: "Pick the gift and the card",
        text: "Choose Gift a Cookbook or Gift a Year of Pro, pick a card design and write their name on it.",
      },
      {
        name: "Get the card right away",
        text: "Pay, then print the gift card at home, or text them the picture or the link.",
      },
      {
        name: "They redeem it and start",
        text: "They scan the QR code or type the code at recipeprinter.com/redeem, then add their own recipes.",
      },
    ],
    featureSections: [
      {
        heading: "Their own recipes, not one more gadget",
        image: "handwritten-to-printed",
        imageAlt: "Mom's handwritten oatmeal cookie card lying on the printed cookbook page made from it.",
        body:
          "Most people who love to cook already own the good pans. What they rarely have is their recipes in one place: the stained index cards, the dinner everyone requests, the cake from a page torn out of a magazine. With RecipePrinter they can bring those together on clean printed pages, so the gift is built around the food they already love to make.",
        afterBody:
          "They take a photo of a handwritten card and get it back typed, with the card itself printed right beside it if they like.",
      },
      {
        heading: "For the cook who'd rather read a recipe on paper",
        image: "card-in-box",
        body:
          `Plenty of great cooks keep a recipe box and follow a card on the counter, not a phone that dims halfway through the gravy. ${"A year of Pro"} gives them 4×6 cards in themes that look at home in that box, printed on any home printer.`,
        links: [{ phrase: "a phone that dims halfway through the gravy", href: "/screen-free-cooking" }],
      },
      {
        heading: "A thoughtful last-minute gift",
        image: "print-cookbook",
        body:
          "There's nothing to ship and nothing to wait for. The card is yours the moment you pay, so it works for a birthday tomorrow, Mother's Day morning or Christmas Eve.",
      },
    ],
    faqHeading: "Questions about giving RecipePrinter",
    faqs: [
      {
        question: "What's a good gift for someone who loves to cook?",
        answer:
          "Something that's about them. Kitchen tools are easy to duplicate and easy to forget, while a cookbook or a set of cards made from a cook's own recipes is one of a kind.",
      },
      {
        question: "Is this a good gift for my mom or grandma?",
        answer:
          "Yes, especially if she keeps recipes on cards or in a binder. If she'd rather not set it up alone, sit down together: redeem it on her account, then photograph her favorite cards with your phone.",
      },
      {
        question: "Does RecipePrinter ship a printed book?",
        answer:
          "No. RecipePrinter makes the cookbook and its print-ready file but doesn't print or ship books. A copy shop can print and bind it, often within a day or two, or an online printer like Lulu can make a hardcover.",
        links: [{ href: "/how-to-print-a-cookbook", label: "How to print a cookbook" }],
      },
      {
        question: "What if they already pay for RecipePrinter?",
        answer:
          "The gift is added to their plan, so their next payment moves later. For anyone else, it starts the day they redeem it.",
      },
      {
        question: "Will the gift renew or charge them later?",
        answer:
          "No. Both gifts are paid once, with nothing to renew, and they never enter any payment details to redeem one. When it ends, they're back on the free plan unless they choose to subscribe.",
      },
      {
        question: "Can they make more than one cookbook?",
        answer:
          "Yes. Gift a Cookbook gives them two months to make and download as many cookbooks as they like.",
      },
      {
        question: "What size is the printed gift card?",
        answer:
          "4.5 by 2.8 inches, a little bigger than a store gift card, on a letter-size page with a line to cut along.",
      },
      {
        question: "Can I give more than one?",
        answer: "Yes. Each gift card is its own purchase with its own code, so you can give one to everyone on your list.",
      },
    ],
    links: [
      { href: "/gift", label: "Gift RecipePrinter" },
      { href: "/redeem", label: "Redeem a gift card" },
      ...cookbookLinks("recipe-book-gift", "family-recipe-book"),
    ],
  },
  {
    slug: "just-the-recipe-alternative",
    opensAs: ["page"],
    copyReviewed: "2026-09-02",
    primaryKeyword: "Just the Recipe alternative",
    // Deliberately narrow. This page used to also claim "print recipe without
    // ads" and "print recipe from website", both of which are other pages'
    // primaries, so three pages were bidding for the same two queries and the
    // thinnest of them was this one. It competes on the brand query only.
    secondaryKeywords: [
      "Just the Recipe alternative",
      // The run-together spelling is how their domain reads and how a good
      // share of people type it, so it stays reachable as a query. It is a
      // keyword only: their name is never SET that way anywhere on the page.
      "justtherecipe alternative",
      "alternative to Just the Recipe",
      "Just the Recipe app alternative",
      "free recipe printing tool",
    ],
    shortLabel: "Just the Recipe",
    pickerGroup: "comparison",
    intent: "Utility SEO",
    initialImportMode: "url",
    title: "A Just the Recipe Alternative Built for Printing",
    description:
      "Both strip a recipe page down to the ingredients and steps. RecipePrinter is built for paper: print it free as a full page, from a link, photo or social post.",
    h1: "A Just the Recipe alternative built for printing",
    anchor: "Just the Recipe alternative",
    lede:
      "Paste a recipe link into either one and you get the ingredients and steps without the backstory. The difference comes next: Just the Recipe keeps it on your screen, RecipePrinter puts it on paper.",
    featureSections: [
      {
        heading: "Made for printing, not just reading",
        proof: "before-after",
        body:
          "Just the Recipe keeps the cleaned-up recipe on a screen, with serving adjustments and printing on its Premium plan. RecipePrinter is built for the paper end of it: a full page for the binder, printed free without an account, or a 4×6 card for the recipe box and several recipes at once with RecipePrinter Pro.",
      },
      {
        heading: "Recipes that never had a link",
        image: "handwritten-card",
        body:
          "Plenty of what you cook never had a URL: a handwritten card, a screenshot from a group chat, a paragraph someone texted you. RecipePrinter reads those the way it reads a link, so they end up on the same printed page as the ones that came off a website.",
      },
      {
        heading: "Full page or 4×6, cut lines, several at once",
        image: "card-in-box",
        body:
          "Choose a full page or a 4×6 card sized for a recipe box, pick a theme, turn on cut lines for card stock, and print several recipes in one job. Full-page printing is free and works without an account; the 4×6 size and premium themes are RecipePrinter Pro, and you can try them free before you buy. Printing several at once is Pro too.",
      },
    ],
    comparison: {
      competitor: "Just the Recipe",
      checked: "December 2026",
      sources: [
        { href: "https://www.justtherecipe.com/", label: "its website" },
        { href: "https://help.justtherecipe.com/article/4-what-is-premium", label: "its help pages" },
        { href: "https://apps.apple.com/us/app/id1598423213", label: "its App Store listing" },
      ],
      groups: [
        {
          title: "Getting recipes in",
          rows: [
            // Kept even though both sides tick it. Opening on the thing both
            // tools do says the table is a comparison rather than a pitch, and
            // it is the row a reader checks first.
            { feature: "From a recipe link", us: true, them: true },
            { feature: "Reading a recipe out of a photo", us: true, them: false },
            { feature: "From text you paste in", us: "Read and laid out for you", them: "Typed into a form yourself" },
            { feature: "An old handwritten card", us: "Take a photo of it", them: "Type it in yourself" },
          ],
        },
        {
          title: "Printing",
          rows: [
            { feature: "Printing a full-page recipe", us: "Free, no account", them: "Paid plan" },
            { feature: "4×6 cards and premium themes", us: "RecipePrinter Pro", them: false },
            { feature: "Cut lines for card stock", us: "RecipePrinter Pro", them: false },
            { feature: "Printing several recipes in one job", us: "RecipePrinter Pro", them: false },
          ],
        },
        {
          title: "Keeping them",
          rows: [
            { feature: "Saving recipes to come back to", us: "Unlimited with a free account", them: "20 free, then paid" },
            { feature: "Cookbook with a cover and chapters", us: `With RecipePrinter Studio (${STUDIO_MONTHLY_PRICE}/mo)`, them: false },
          ],
        },
        {
          title: "In the kitchen",
          rows: [
            { feature: "Using it on a phone", us: "Any browser, no install", them: "Web, plus iOS and Android apps" },
          ],
        },
      ],
    },
    faqHeading: "Questions about RecipePrinter and Just the Recipe",
    faqs: [
      {
        question: "How do I choose between them?",
        answer:
          "By where the recipe ends up. If you cook from a screen, that's what Just the Recipe does. If it ends up on paper, in a card box or a binder, that is what RecipePrinter does.",
      },
      {
        question: "What does each one cost?",
        answer:
          `Just the Recipe is free to read recipes and to save up to 20; printing, unlimited saves and serving adjustments are on Premium. RecipePrinter is free to print full-page recipes, with no account and ${FREE_IMPORTS_PHRASE}. ${FREE_THEMES_PHRASE} are free themes. RecipePrinter Pro (${PRO_PRICE_SENTENCE}) adds ${PRO_INCLUDES_PHRASE}. RecipePrinter Studio (${STUDIO_PRICE_SENTENCE}) adds cookbooks.`,
      },
      {
        question: "Can I bring my saved Just the Recipe recipes over?",
        answer:
          "Not directly. There's no export from Just the Recipe that RecipePrinter can read, so the quickest route is pasting the original links in again. Paprika export files and CookPilot libraries do come straight across.",
      },
      {
        question: "Does RecipePrinter have an app?",
        answer:
          "No. It runs in any browser, on a phone or a computer, so there's nothing to install and nothing to sign into before you print.",
      },
    ],
    links: [
      { href: "/print-recipe-from-website", label: "Print a recipe from a website" },
      { href: "/print-recipe-without-ads", label: "Print without ads" },
      { href: "/recipe-card-printer", label: "Make printable recipe cards" },
      { href: "/canva-recipe-card-alternative", label: "Canva alternative for recipe cards" },
    ],
  },
  {
    slug: "reciscan-alternative",
    opensAs: ["page"],
    copyReviewed: "2026-09-02",
    primaryKeyword: "ReciScan alternative",
    secondaryKeywords: [
      "recipe scanner alternative",
      "recipe card maker",
      "preserve family recipes",
      "family recipe book ideas",
    ],
    shortLabel: "ReciScan",
    pickerGroup: "comparison",
    intent: "Preservation and Gift SEO",
    // Preservation by intent, but someone searching a competitor's name wants
    // to try the thing now, so capture stays in the hero like the other
    // alternative page rather than waiting below an explanation.
    layout: "capture-first",
    initialImportMode: "image",
    title: "ReciScan Alternative for Printing Recipes | RecipePrinter",
    description:
      "Looking for a ReciScan alternative? Turn recipe photos and handwritten cards into editable recipes you can review and print right away.",
    h1: "A ReciScan alternative built for printing",
    anchor: "ReciScan alternative",
    lede:
      "Both read links, photos and pasted text. ReciScan turns them into a bound cookbook and ships it to you. RecipePrinter gives you the pages: print them now, keep the PDF, or take the file to a print shop.",
    featureSections: [
      {
        heading: "A card, a page, or the whole cookbook",
        proof: "card",
        body:
          "ReciScan is built around a bound 6 × 9 book that it prints and ships, with home-print PDFs for subscribers. RecipePrinter hands you the file: a 4×6 card for the box by the stove, a full page for a binder, or a cookbook with a cover and chapters, ready to print or have bound. Printing one card tonight doesn't rule out the cookbook.",
      },
      {
        heading: "Nothing to install",
        image: "mobile-vs-desktop",
        body:
          "RecipePrinter is a web page, so a link, a photo or a block of pasted text becomes a printable recipe in the same browser you're reading this in, without an install or an account.",
      },
    ],
    comparison: {
      competitor: "ReciScan",
      checked: "December 2026",
      sources: [
        { href: "https://reciscan.app/", label: "its website" },
        { href: "https://reciscan.app/faq", label: "its FAQ" },
        { href: "https://apps.apple.com/us/app/reciscan/id6478405196", label: "its App Store listing" },
      ],
      groups: [
        {
          title: "Getting recipes in",
          rows: [
            { feature: "Links, photos, pasted text, handwritten cards", us: true, them: true },
          ],
        },
        {
          title: "What you can print",
          rows: [
            { feature: "A 4×6 card for a recipe box, with cut lines", us: "RecipePrinter Pro", them: false },
            { feature: "A full page for a binder", us: true, them: false },
            { feature: "Printing it yourself", us: "Free for full page; Pro for 4×6", them: true },
          ],
        },
        {
          title: "Making a cookbook",
          rows: [
            { feature: "A cookbook you print or download yourself", us: `With RecipePrinter Studio (${STUDIO_MONTHLY_PRICE}/mo)`, them: "PDF download for subscribers" },
            { feature: "Spiral or hardcover layout", us: "US Letter spiral or hardcover, 8 × 10 hardcover", them: "Coil, saddle stitch, perfect bound, hardcover, all 6 × 9" },
          ],
        },
        {
          title: "Getting started",
          rows: [
            { feature: "What you have to install", us: "Nothing, any browser", them: "Nothing on the web; iPhone and Android apps too", plain: true },
            { feature: "What it costs to start", us: "Free, no account", them: "Free to start, $\u20604.99 a month for extras", plain: true },
          ],
        },
      ],
    },
    faqHeading: "Questions about RecipePrinter and ReciScan",
    faqs: [
      {
        question: "How do I choose between them?",
        answer:
          "By what you want at the end. If it's one bound cookbook of the whole collection, ReciScan prints and ships that. If it's recipes on paper you can cook from this week, in a box or a binder, that's RecipePrinter.",
      },
      {
        question: "What does each one cost?",
        // ReciScan's $4.99 carries a word joiner so only ours is shown in the
        // visitor's currency (see localizePriceText).
        answer:
          `ReciScan is free to start, with a $\u20604.99 monthly subscription for covers and extras, and printed books priced by binding and page count. RecipePrinter is free to print full-page recipes, with no account. ${FREE_THEMES_PHRASE} are free themes. RecipePrinter Pro (${PRO_PRICE_SENTENCE}) adds ${PRO_INCLUDES_PHRASE}. RecipePrinter Studio (${STUDIO_PRICE_SENTENCE}) adds cookbooks you design and download yourself.`,
      },
      {
        question: "Can RecipePrinter send me a printed cookbook?",
        answer:
          "RecipePrinter doesn't print or mail cookbooks. It builds the finished cookbook as a print-ready file: run it on a home printer, keep the PDF, or take it to a print shop to have bound. A copy shop works from the same file if you would rather not print it yourself.",
        links: [{ href: "/how-to-print-a-cookbook", label: "How to print a cookbook" }],
      },
      {
        question: "What if I only want a few recipes, not a whole cookbook?",
        answer:
          "You can. There's no minimum and nothing to finish: print one card, print three, come back in a month. The cookbook is there when you want it, and not before.",
      },
    ],
    links: [
      { href: "/print-recipe-from-photo", label: "Print a recipe from a photo" },
      { href: "/preserve-family-recipes", label: "Preserve family recipes" },
      { href: "/recipe-binder", label: "Build a recipe binder" },
      { href: "/family-recipe-book", label: "How to make a family cookbook" },
      { href: "/createmycookbook-alternative", label: "CreateMyCookbook alternative" },
      { href: "/digitize-recipe-cards", label: "Digitize recipe cards" },
    ],
  },
  {
    slug: "canva-recipe-card-alternative",
    opensAs: ["card"],
    primaryKeyword: "Canva recipe card alternative",
    // Not "recipe card maker" / "printable recipe card generator" or
    // "cookbook maker": those are /recipe-card-printer's and /cookbook-maker's,
    // and this page links to both.
    secondaryKeywords: [
      "Canva alternative for recipe cards",
      "recipe card template alternative",
      "Canva recipe template alternative",
      "make recipe cards without Canva",
    ],
    shortLabel: "Canva",
    pickerGroup: "comparison",
    intent: "Utility SEO",
    heroImage: "multi-themes",
    initialImportMode: "url",
    importSubmitLabel: "Make recipe card",
    title: "Canva Alternative for Recipe Cards | RecipePrinter",
    description:
      "Looking for a Canva alternative for recipe cards? Paste a recipe link, upload a photo, or add the text, and RecipePrinter turns it into a printable recipe card.",
    h1: "A Canva alternative for recipe cards",
    anchor: "Canva alternative for recipe cards",
    lede:
      "Canva gives you a blank design and lets you build the recipe card yourself. RecipePrinter starts with the recipe. Paste a link, upload a photo, or add the text, and it turns the recipe into a card that's ready to review and print.",
    ledeAfter: "Preview your recipe cards for free. Print them with RecipePrinter Pro.",
    featureSections: [
      {
        heading: "No typing, no copying box by box",
        image: "steps",
        body:
          "In a design tool, a recipe card is a layout you fill in yourself: the title in one box, the ingredients in another, the instructions somewhere else.",
        afterBody:
          "RecipePrinter is a recipe card maker that starts with the recipe instead. Paste a website link, upload a photo of a handwritten card, or paste the text, and it becomes an editable recipe you can print.",
        links: [{ phrase: "recipe card maker", href: "/recipe-card-printer" }],
      },
      {
        heading: "Long recipes fit without fiddling",
        image: "show-photo",
        body:
          "Some recipes don't fit on one side of a 4×6 card. Instead of shrinking the type or rearranging everything by hand, RecipePrinter continues the recipe onto the back of the card.",
        afterBody:
          "Two-sided printing is on by default. Set your printer to flip on the long edge and the front and back line up.",
      },
      {
        heading: "Where Canva is the better choice",
        image: "card",
        body:
          "If you want full control over every element, Canva is the better tool. You can design from a blank canvas, move elements anywhere, use a huge template library, and make something that doesn't need to behave like a recipe.",
        afterBody:
          "RecipePrinter is narrower on purpose. It's built for recipes, so you give up some design freedom in exchange for less setup.",
      },
    ],
    comparison: {
      competitor: "Canva",
      checked: "October 2026",
      sources: [
        { href: "https://www.canva.com/pricing/", label: "its pricing page" },
        { href: "https://www.canva.com/print/", label: "its print page" },
      ],
      groups: [
        {
          title: "Getting recipes in",
          rows: [
            { feature: "From a recipe link", us: "Reads the recipe for you", them: "You add the recipe yourself" },
            { feature: "From a photo of a handwritten card", us: "Reads it into editable text", them: "You place the photo or the text in your layout" },
            { feature: "From text you paste in", us: "Formats the recipe for you", them: "Paste it into your layout" },
          ],
        },
        {
          title: "Designing",
          rows: [
            { feature: "Ready-made recipe card designs", us: "Recipe-specific themes", them: "Large template library" },
            { feature: "Free-form design with your own elements", us: false, them: "Full layout and design control" },
            { feature: "A long recipe that doesn't fit", us: "Continues on the back of the card", them: "Resize or rearrange the layout" },
          ],
        },
        {
          title: "Printing",
          rows: [
            { feature: "Printing at home", us: "Full pages free; 4×6 cards with Pro", them: true },
            { feature: "Printed and delivered to you", us: false, them: "Canva Print, where available" },
          ],
        },
        {
          title: "Cookbooks",
          rows: [
            { feature: "Cookbook with a cover, chapters, and contents", us: "Built from your recipes", them: "Create and arrange each page yourself" },
          ],
        },
      ],
    },
    faqHeading: "Questions about RecipePrinter and Canva",
    faqs: [
      {
        question: "How do I choose between them?",
        answer:
          "If you want to design every detail yourself, Canva gives you more freedom. If you already have the recipe and want a clean printable recipe card or cookbook without laying it out by hand, RecipePrinter is built for that.",
      },
      {
        question: "What does each one cost?",
        answer: `Canva has a free plan and paid Canva Pro plans; current pricing is on Canva's site. RecipePrinter prints full-page recipes free, with no account. RecipePrinter Pro (${PRO_PRICE_SENTENCE}) adds ${PRO_INCLUDES_PHRASE}. RecipePrinter Studio (${STUDIO_PRICE_SENTENCE}) is the full cookbook designer.`,
      },
      {
        question: "Can I make a whole cookbook instead of single cards?",
        answer:
          "Yes. RecipePrinter turns your recipes into a cookbook with a cover, chapters, section pages, and a table of contents. Download the finished cookbook as a PDF to print at home or with a printing service.",
        links: [{ href: "/canva-cookbook-alternative", label: "Canva alternative for cookbooks" }],
      },
      {
        question: "Can I print several recipe cards at once?",
        answer:
          "Yes, with RecipePrinter Pro. Add the recipes you want, then print them in one job with the same card size and theme, so the stack matches.",
        links: [{ href: "/print-multiple-recipes", label: "Print multiple recipes at once" }],
      },
    ],
    links: [
      { href: "/recipe-card-printer", label: "Make printable recipe cards" },
      { href: "/print-multiple-recipes", label: "Print multiple recipes at once" },
      { href: "/canva-cookbook-alternative", label: "Canva cookbook alternative" },
      { href: "/cookbook-maker", label: "Online cookbook maker" },
      { href: "/handwritten-recipes-to-cookbook", label: "Turn handwritten recipes into a cookbook" },
      { href: "/just-the-recipe-alternative", label: "Just the Recipe alternative" },
    ],
  },
  {
    slug: "canva-cookbook-alternative",
    opensAs: ["cookbook"],
    primaryKeyword: "Canva cookbook alternative",
    // Its own page, not a tab on /canva-recipe-card-alternative: a cookbook
    // visitor wants "Start a cookbook" and the per-book price, a card visitor
    // wants to paste a link and print. The two pages link to each other.
    secondaryKeywords: [
      "Canva alternative for cookbooks",
      "Canva recipe book alternative",
      "make a cookbook without Canva",
      "Canva cookbook template alternative",
      "recipe book maker",
    ],
    shortLabel: "Canva cookbooks",
    pickerGroup: "comparison",
    intent: "Preservation and Gift SEO",
    // Lacey's quote alone, straight after the table: she made her cookbook
    // in Canva first, so it answers this page's question better than any
    // reason list (Amelia, 2026-12-22). Not repeated anywhere else here.
    proofQuoteOnly: true,
    layout: "capture-first",
    heroImage: "cookbook-cover-wide",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    title: "Canva Cookbook Alternative | Make a Recipe Book Faster | RecipePrinter",
    description:
      "Looking for an alternative to Canva cookbook templates? RecipePrinter automatically imports your recipes, lays out your cookbook and creates a printable PDF.",
    h1: "A Canva alternative for making a cookbook",
    anchor: "Canva cookbook alternative",
    lede:
      "Instead of copying ingredients and instructions into a Canva template and adjusting each page, add your recipe links, photos or screenshots to RecipePrinter. We'll automatically import your recipes and lay out your cookbook so you can focus on personalizing it.",
    featureSections: [
      {
        // Checked 2026-12-22 in CookPilot: a shared Canva design's view link
        // is read page by page, every typed recipe card coming in as its own
        // recipe (CP-PARSER-096; release 4C live 2026-12-15, 49 of 49 and
        // 50 of 50 cards on staging; CP-PARSER-131 live 2026-12-21 for
        // Canva's newer page shape; checked again on staging 2026-12-22, 50 of
        // 50 recipes found). Text in a picture isn't read, and a
        // long downloaded PDF can pass one import's limit (lib/pdfPlan), so
        // the link is what this sells; the FAQ gives the next move for both.
        heading: "Already started your cookbook in Canva?",
        image: "canva-import",
        body:
          "Bring your recipes with you. Share your Canva cookbook with a view link and paste it into RecipePrinter. Every recipe you typed comes in as an editable recipe on its own cookbook page, so you don't have to start over.",
      },
      {
        heading: "Spend less time formatting recipes",
        image: "addrecipes-cookbook",
        body:
          "Add your recipe links, photos and screenshots. RecipePrinter automatically imports your ingredients and instructions and creates consistently formatted cookbook pages.",
      },
      {
        heading: "Change your book without redoing the design",
        image: "organize-cookbook",
        body:
          "Add new recipes, move them between chapters or choose a different theme. Your cookbook's layouts, table of contents and page numbers update automatically.",
      },
      {
        heading: "Your recipes, your cookbook",
        exampleCookbook: true,
        body:
          "Personalize your cover, colors, fonts and chapter pages, then download your finished cookbook to print wherever you like.",
      },
    ],
    // The typical cookbook-making experience in each, in plain words a reader
    // needs no Canva knowledge for, without implying Canva has no automation:
    // its Grab Text and Bulk Create stay in the sources (Amelia, 2026-12-22).
    // No checkmarks and no photo book page limits.
    comparison: {
      competitor: "Canva",
      heading: "RecipePrinter vs. Canva",
      checked: "December 2026",
      sources: [
        { href: "https://www.canva.com/templates/?query=cookbook", label: "its cookbook templates" },
        { href: "https://www.canva.com/help/using-grab-text/", label: "its Grab Text help" },
        { href: "https://www.canva.com/help/bulk-create/", label: "its Bulk Create help" },
        { href: "https://www.canva.com/help/download-file-types/", label: "its download help" },
      ],
      groups: [
        {
          title: "",
          rows: [
            { feature: "Website and social media recipes", us: "Import directly from links", them: "Copy recipes into your design", plain: true },
            { feature: "Handwritten recipe cards", us: "Import recipes from photos", them: "Convert or type text and format it", plain: true },
            { feature: "Cookbook page layouts", us: "Automatically formatted", them: "Fill in cookbook templates", plain: true },
            { feature: "Table of contents", us: "Updates automatically", them: "Create your own", plain: true },
            { feature: "Cookbook design", us: "Customizable cookbook themes", them: "Free-form design editor", plain: true },
            { feature: "Printable PDF", us: "Included with Studio", them: "Available", plain: true },
          ],
        },
      ],
      // A quiet line, not the price box: smaller and subtler (Amelia, 2026-12-22).
      priceLine: `You can start your cookbook and preview it for free. RecipePrinter Studio is ${STUDIO_MONTHLY_PRICE}/month and includes ${STUDIO_COST_INCLUDES_PHRASE}.`,
    },
    faqHeading: "Questions about RecipePrinter and Canva cookbooks",
    faqs: [
      {
        question: "Can I make a cookbook in Canva?",
        answer:
          "Yes. Canva offers customizable cookbook templates. RecipePrinter takes a different approach by automatically importing your recipes and formatting the cookbook pages for you.",
      },
      {
        question: "Which is better for making a cookbook, Canva or RecipePrinter?",
        answer:
          "Canva is a good option if you enjoy designing each page yourself. With RecipePrinter, you can import recipes directly from websites, social media, photos and screenshots without retyping them. Your cookbook comes together automatically, complete with chapters, page numbers and a table of contents, so you can spend your time personalizing it.",
      },
      {
        question: "Can I import a cookbook I've already started in Canva?",
        answer:
          "Yes. In Canva, choose Share, let anyone with the link view your design, then copy the link and paste it into RecipePrinter. Every recipe you typed into the design comes in as an editable recipe. Use the link rather than a downloaded PDF, because a long PDF may need adding in parts. If a recipe in your design is a photo, like a scanned card, add that photo to RecipePrinter on its own and it's read the same way.",
      },
      {
        question: "How much does RecipePrinter cost compared to Canva?",
        answer: `Canva offers free templates and paid design features. You can preview your cookbook in RecipePrinter for free. Studio costs ${STUDIO_MONTHLY_PRICE}/month and includes ${STUDIO_COST_INCLUDES_PHRASE}.`,
      },
      {
        question: "Can I print my RecipePrinter cookbook anywhere?",
        answer:
          "Yes. Download your finished cookbook as a PDF and print it at home or through your preferred printing service. Printing costs are paid directly to that service.",
        links: [{ href: "/how-to-print-a-cookbook", label: "How to print a cookbook" }],
      },
    ],
    links: [
      ...cookbookLinks("createmycookbook-alternative", "cookbook-maker", "make-your-own-cookbook", "printable-cookbook-pdf"),
      { href: "/canva-recipe-card-alternative", label: "Canva alternative for recipe cards" },
    ],
  },
  {
    slug: "createmycookbook-alternative",
    opensAs: ["cookbook"],
    primaryKeyword: "CreateMyCookbook alternative",
    // Not "cookbook maker" or "family recipe book": those are other pages'
    // primaries, linked from here instead.
    secondaryKeywords: [
      "Create My Cookbook alternative",
      "alternative to CreateMyCookbook",
      "Heritage Cookbook alternative",
      "family cookbook maker",
      "cookbook from handwritten recipes",
    ],
    shortLabel: "CreateMyCookbook",
    pickerGroup: "comparison",
    intent: "Preservation and Gift SEO",
    // A competitor search wants to try the thing now, like the other
    // alternative pages.
    // Lacey's quote is about Canva; the generic reasons repeat the table.
    noProof: true,
    layout: "capture-first",
    // The finished book first; the designer is in the feature sections.
    heroImage: "printed-cookbook",
    importSubmitLabel: "Start a cookbook",
    importHint: "Preview your cookbook for free.",
    title: "CreateMyCookbook Alternative: Features & Pricing | RecipePrinter",
    description:
      "Compare RecipePrinter and CreateMyCookbook. Automatically import your recipes, create a personalized cookbook and download a print-ready PDF with RecipePrinter.",
    h1: "A CreateMyCookbook alternative",
    anchor: "CreateMyCookbook alternative",
    lede:
      "RecipePrinter automatically imports your recipes from websites, social media, handwritten cards and recipe apps, creating a cookbook you can personalize and print wherever you like.",
    featureSections: [
      {
        heading: "Your recipes are already written",
        image: "cookbook-imports",
        body:
          "Import recipes you've saved from websites, social media, recipe apps, photos and handwritten cards. RecipePrinter automatically turns them into editable recipes and creates your cookbook pages for you.",
      },
      {
        heading: "A cookbook designed around your recipes",
        exampleCookbook: true,
        body:
          "Choose your favorite cookbook design, personalize your cover and organize your recipes into chapters. RecipePrinter takes care of the page layouts, table of contents and page numbering as your cookbook comes together.",
      },
      {
        heading: "Make your cookbook once, print it anywhere",
        image: "spiral-and-binder",
        body:
          "Download your finished cookbook and print it at home, have it spiral-bound or order hardcover copies through an online printing service. Your PDF is yours to keep and print as often as you'd like.",
        afterBody: "Read our cookbook printing guide.",
        links: [{ phrase: "cookbook printing guide", href: "/how-to-print-a-cookbook" }],
      },
    ],
    // Checked against createmycookbook.com 2026-12-19: no link or Paprika
    // import is advertised on it, so those recipes are typed in by hand
    // ("Manual entry", Amelia's wording). Photos,
    // handwritten recipes and PDFs go through its paid recipe credits
    // (WeTypeIt), first 10 free (Amelia, 2026-12-19).
    comparison: {
      competitor: "CreateMyCookbook",
      heading: "RecipePrinter vs. CreateMyCookbook",
      checked: "December 2026",
      sources: [
        { href: "https://www.createmycookbook.com/books/pricing", label: "its pricing page" },
        { href: "https://www.createmycookbook.com/wetypeit", label: "its WeTypeIt page" },
        { href: "https://www.createmycookbook.com/shipping_policy", label: "its shipping policy" },
      ],
      groups: [
        {
          title: "",
          rows: [
            { feature: "Website and social media recipes", us: "Automatic import from links", them: "Manual entry", plain: true },
            { feature: "Recipes saved in Paprika", us: "Import your entire collection", them: "Manual entry", plain: true },
            { feature: "Photos, handwritten recipes and PDFs", us: "Unlimited imports with Studio", them: "First 10 free, then pay per recipe", plain: true },
            { feature: "Download your cookbook", us: "Print-ready PDF with Studio", them: "Paid eCookbook for digital reading", plain: true },
            { feature: "Printing your cookbook", us: "At home or through your preferred printer", them: "Printed and shipped to you", plain: true },
            { feature: "Additional printed copies", us: "No additional RecipePrinter fees", them: "Pay per printed copy", plain: true },
          ],
        },
      ],
      priceNote: {
        title: `Make your cookbook for ${STUDIO_MONTHLY_PRICE}/month`,
        body: `Import unlimited recipes, ${whenCollecting("collect more from everyone with one link, ")}personalize your cookbook and download a PDF that is yours to keep. Cancel when you're finished.`,
        note: "Printing costs are paid directly to your chosen printing service.",
      },
    },
    faqHeading: "Questions about RecipePrinter and CreateMyCookbook",
    faqs: [
      {
        question: "How much does CreateMyCookbook cost compared to RecipePrinter?",
        answer: `CreateMyCookbook offers a free designer, with printed books starting at $19.95 for softcover, $24.95 for spiral-bound and $39.95 for hardcover. Additional recipe imports and shipping may cost extra. RecipePrinter Studio costs ${STUDIO_MONTHLY_PRICE} per month and includes ${STUDIO_COST_INCLUDES_PHRASE}. You pay your chosen printing service directly.`,
      },
      {
        question: "Can I try RecipePrinter before paying?",
        answer: "Yes. You can import up to 10 recipes every 30 days and preview how they look in your cookbook for free.",
      },
      {
        question: "Does CreateMyCookbook give you a PDF?",
        answer:
          "CreateMyCookbook offers a downloadable eCookbook for digital reading. RecipePrinter Studio provides a print-ready PDF intended for printing at home or through your preferred printing service.",
      },
      {
        question: "Can family members contribute recipes?",
        answer:
          whenCollecting(
            STUDIO_COLLECT_ANSWER,
            "Yes. Ask your family members to send photos, screenshots, links or written recipes, and RecipePrinter will automatically import them into your collection.",
          ),
      },
      {
        question: "Can I continue making changes after I cancel Studio?",
        answer:
          "Your recipes and cookbooks stay saved, and any PDFs you've downloaded are yours to keep. You can continue adding and editing recipes within the free plan's limits and resubscribe whenever you're ready to customize or download an updated cookbook.",
      },
    ],
    links: cookbookLinks("canva-cookbook-alternative", "cookbook-maker", "family-recipe-book", "handwritten-recipes-to-cookbook", "how-to-print-a-cookbook"),
  },
];

export const SEO_LANDING_PAGE_MAP = new Map(
  SEO_LANDING_PAGES.map((page) => [page.slug, page]),
);

/**
 * The words another page should use when linking here. Never render `title` as
 * link text: a title is written to win a click in a search result ("Free …"),
 * an anchor is written to tell Google and the reader what sits on the other
 * end of the link. See `SeoLandingPage.anchor`.
 */
export function anchorFor(page: SeoLandingPage): string {
  return page.anchor ?? page.h1;
}

/** What the page's main button opens. */
export function opensOn(page: SeoLandingPage): OpensAs {
  return page.opensAs[0];
}

/** Whether the page's main button starts a cookbook (a binder is one). */
export function startsCookbook(page: SeoLandingPage): boolean {
  return opensOn(page) === "cookbook" || opensOn(page) === "binder";
}

/** The layout template a page renders with (explicit override, else by intent). */
export function layoutForPage(page: SeoLandingPage): "capture-first" | "guide-first" {
  return page.layout ?? (page.intent === "Utility SEO" ? "capture-first" : "guide-first");
}

export function seoLandingPageMetadata(page: SeoLandingPage): Metadata {
  const metadata = pageMetadata({
    title: page.title,
    description: page.description,
    path: `/${page.slug}`,
  });
  // A title that already names the site stands as written; the layout's
  // "· RecipePrinter" template would say it twice. Read off the title itself,
  // not a hand-kept slug list, which missed /christmas-recipe-book.
  if (page.title.includes(SITE_NAME)) {
    metadata.title = { absolute: page.title };
    metadata.openGraph = { ...metadata.openGraph, title: page.title };
    metadata.twitter = { ...metadata.twitter, title: page.title };
  }
  return metadata;
}

/** What a page hands its capture block (SeoCapture). */
export function seoCaptureProps(page: SeoLandingPage) {
  const initialMode = page.initialImportMode ?? "url";
  return {
    initialMode,
    // The capture shows every source, so its button label is on every tab.
    // A photo or Paprika page's label ("Read the photo", "Open a Paprika file")
    // names its own source and would be wrong under Link or Text; the Photo
    // tab says "Scan my photo" (or "Scan my PDF") unless the page names its
    // own (`importPhotoSubmitLabel`).
    submitLabel:
      (initialMode === "url" || initialMode === "text" ? page.importSubmitLabel : undefined) ??
      "Make it printable",
    fieldLabel: page.importFieldLabel,
    placeholder: page.importPlaceholder,
    uploadTitle: page.importUploadTitle,
    photoSubmitLabel: initialMode === "image" ? page.importPhotoSubmitLabel : undefined,
    primarySource: page.importPrimarySource,
    opensAs: opensOn(page),
  } as const;
}

/**
 * What the upgrade dialog says when it sells Studio (lib/studioProduct.ts):
 * opened by a book tool, a large book or a cookbook download once Studio is
 * live. The Pro dialog's words stay in lib/proUpgradeCopy.ts.
 *
 * DRAFT COPY, for Amelia's review before launch (the consolidated plan's copy
 * review): titles, benefit lines and the picture.
 */
import { whenCollecting } from "@/lib/collectRecipesLive";
import { DIALOG_BACKDROP, type ProDialogImage, type ProUpgradeCopy } from "@/lib/proUpgradeCopy";
import { wordsFor, type BookWords } from "@/lib/bookKind";
import { STUDIO_BENEFITS, STUDIO_BOOKS_BENEFIT, STUDIO_DESIGN_BENEFIT, STUDIO_DOWNLOAD_BENEFIT, STUDIO_INCLUDES_PRO_BENEFIT, studioBenefits } from "@/lib/planBenefits";

/** What opened a Studio dialog. The page passes these as the upgrade trigger,
    so `paywall_viewed` names them like every other trigger. */
export const STUDIO_TRIGGERS = {
  cover: "studio_cover",
  chapters: "studio_chapters",
  layout: "studio_layout",
  download: "studio_download",
  largeBook: "studio_large_book",
  collect: "studio_collect",
  /** A Studio upgrade with no one tool behind it (Settings, the header). */
  general: "studio_general",
} as const;

export type StudioTrigger = (typeof STUDIO_TRIGGERS)[keyof typeof STUDIO_TRIGGERS];

const STUDIO_TRIGGER_SET = new Set<string>(Object.values(STUDIO_TRIGGERS));

export function isStudioTrigger(trigger: string): trigger is StudioTrigger {
  return STUDIO_TRIGGER_SET.has(trigger);
}

/** The plan a dialog opened by `trigger` sells: Studio for Studio's
    triggers, Pro for every other. */
export function planForTrigger(trigger: string): "pro" | "studio" {
  return isStudioTrigger(trigger) ? "studio" : "pro";
}

/** "Create unlimited cookbooks" as the Collect recipes dialog says it. */
export const COLLECT_BOOKS_BENEFIT = "Create unlimited cookbooks and download print-ready PDFs";

/** Each Studio paywall's title, and the line of Studio's list
    (lib/planBenefits) that goes first there. `list` is a whole list of its
    own instead. */
const DESIGN_LEAD = [STUDIO_DESIGN_BENEFIT];
/** The button says what happens next, for what opened it (Amelia, 2026-12-11). */
const LEAD_BY_TRIGGER: Record<StudioTrigger, { title: string; body?: string; lead: string[]; list?: readonly string[]; cta: string }> = {
  studio_cover: { title: "Design your cover with Studio", lead: DESIGN_LEAD, cta: "Get Studio and design your cover" },
  studio_chapters: { title: "Organize your book into chapters with Studio", lead: DESIGN_LEAD, cta: "Get Studio and add chapters" },
  studio_layout: { title: "Lay out your pages your way with Studio", lead: DESIGN_LEAD, cta: "Get Studio and change the layout" },
  studio_download: { title: "Download your cookbook with Studio", lead: [STUDIO_DOWNLOAD_BENEFIT], cta: "Get Studio and download" },
  studio_large_book: { title: "Make your cookbook as big as you like with Studio", lead: [], cta: "Get Studio and add recipes" },
  studio_collect: {
    // The outcome, not the plan; what comes with Pro goes last. Her own words
    // and list, for someone asking other people for recipes (Amelia, 2027-01-01).
    title: "Bring everyone's recipes together",
    body: "Share a link with family and friends so they can send you their favorite recipes. Choose which ones to add to your cookbook.",
    lead: [],
    list: [
      "Collect recipes without requiring contributors to sign up",
      "Choose which recipes to include in your cookbook",
      "Personalize covers, chapters and page layouts",
      COLLECT_BOOKS_BENEFIT,
      STUDIO_INCLUDES_PRO_BENEFIT,
    ],
    cta: "Get Studio and collect recipes",
  },
  studio_general: { title: "Make cookbooks with Studio", lead: [], cta: "Get Studio" },
};

const STUDIO_IMAGE = {
  // The holiday banner's photo, the whole book in view (Amelia, 2026-12-11:
  // the close crop was too zoomed in).
  src: "/images/cookbook.jpeg",
  alt: "A printed RecipePrinter cookbook with its own cover",
  width: 1600,
  height: 2400,
};

/** Collect recipes' own picture: Grandma sending a recipe through the shared
    link, and under it, everyone's recipes picked (Amelia's concept,
    2027-01-01), on the same blue as the other dialogs (2027-01-01). */
const COLLECT_IMAGE: ProDialogImage = {
  src: "/images/dialog-collect-recipes.jpg",
  phoneSrc: "/images/dialog-collect-tall-phone.jpg",
  backdrop: DIALOG_BACKDROP,
  alt: "Grandma sending her bruschetta to Our Family Cookbook through a shared link, above recipes from Grandma, Mom and Aunt Sarah, all picked",
  width: 1600,
  height: 2400,
};

/** A book tool's own picture (Amelia, 2026-12-30): chapters is Organize's own
    drag into a new chapter, simplified; cover is her
    photo of the printed book; download is a cookbook PDF as macOS draws its
    icon, under the file name the app gives it. Her own food photos only,
    never AI ones, and no invented controls. Every other Studio door shows the finished
    cookbook. */
const IMAGE_BY_TRIGGER: Partial<Record<StudioTrigger, ProDialogImage>> = {
  studio_collect: COLLECT_IMAGE,
  studio_cover: {
    src: "/images/dialog-studio-cover.jpg",
    alt: "A printed spiral cookbook, its cover six food photos around the title Our Family Cookbook",
    width: 1600,
    height: 2020,
  },
  studio_chapters: {
    src: "/images/dialog-studio-chapters.jpg",
    alt: "Mint Cookies being dragged out of a Dinners chapter into a new Sweets chapter",
    width: 1600,
    height: 2020,
  },
  studio_download: {
    src: "/images/dialog-studio-download.jpg",
    alt: "A cookbook PDF as a file on a computer, its cover showing",
    width: 1600,
    height: 2020,
  },
};

/**
 * A paying Pro Annual member's Studio dialog (lib/studioAddon.ts; Amelia,
 * 2026-12-18): two cards. Studio added to their Pro by the month, their year
 * left as it is, or their year switched to Studio Annual in the customer
 * portal. The add-on's price comes from lib/visitorCurrency.
 */
export const STUDIO_ADDON_CARDS = {
  // Pro's own heading ("Print your recipes faster…") never sells Studio: a
  // Pro member already has it (Amelia, 2026-12-18).
  title: whenCollecting(
    "Make cookbooks and collect everyone's recipes with Studio",
    "Get unlimited cookbooks and designs with Studio",
  ),
  addon: {
    name: "Studio monthly add-on",
    body: "Unlimited cookbooks with your existing Pro plan.",
    cta: "Add Studio",
    note: "Cancel your add-on anytime in Settings. It ends when your Pro plan ends.",
  },
  year: {
    name: "Studio annual plan",
    body: "Unlimited cookbooks and all Pro benefits. Credit for unused Pro time.",
    cta: "Switch to Studio Annual",
  },
} as const;

/** The add-on dialog's heading: the title of the Studio tool that opened it
    ("Design your cover…"), else the add-on's own. Settings and the header
    open it with Pro's default title. */
export function studioAddonTitle(title: string): string {
  const feature = Object.values(LEAD_BY_TRIGGER).find(
    (lead) => (lead.title === title || wordsFor("binder").say(lead.title.replace("your book ", "your binder ")) === title) && lead !== LEAD_BY_TRIGGER.studio_general,
  );
  return feature ? title : STUDIO_ADDON_CARDS.title;
}

/** Studio's list in a binder's words. "Create unlimited cookbooks" is what the
    plan includes, whatever this book is called, so it stays. */
export const benefitIn = (words: BookWords) => (benefit: string) => ([STUDIO_BOOKS_BENEFIT, COLLECT_BOOKS_BENEFIT].includes(benefit) ? benefit : words.say(benefit));

export function studioUpgradeCopy(trigger: StudioTrigger, words: BookWords = wordsFor("cookbook")): ProUpgradeCopy {
  const { title, body, lead, list, cta } = LEAD_BY_TRIGGER[trigger];
  return {
    title: words.say(title.replace("your book ", `your ${words.kind === "binder" ? "binder" : "book"} `)),
    body: body && words.say(body),
    benefits: STUDIO_BENEFITS.map(benefitIn(words)),
    highlights: STUDIO_BENEFITS.map(benefitIn(words)),
    studioLed: (list ?? studioBenefits(...lead)).map(benefitIn(words)),
    ctaLabel: words.say(cta),
    listHeading: "Studio includes",
    images: [IMAGE_BY_TRIGGER[trigger] ?? STUDIO_IMAGE],
  };
}

export const STUDIO_PICTURE = STUDIO_IMAGE;

/** The words for a door with no one feature behind it, once Studio is live:
    the title and line say both plans, and that one builds on the other. */
export const GENERAL_UPGRADE_COPY = {
  title: "Upgrade RecipePrinter",
  body: "Pick the plan for what you're making. You can switch or cancel any time.",
};

export const FREE_TAGLINE = "For printing your favorite recipes";

/**
 * Under a paid plan's price, the same words for Pro and Studio (Amelia,
 * 2026-12-11): a different line under Studio read as Studio being the more
 * flexible subscription. `yearlyTotal` is the localized yearly price.
 */
export function billingNote(cycle: "monthly" | "annual", yearlyTotal: string): string {
  return cycle === "annual" ? `Billed yearly at ${yearlyTotal}` : "Billed monthly";
}

/** Said once under a plan comparison, for the period selected: the same
    for every plan. */
export const PLAN_CANCEL_NOTE = {
  monthly: "Cancel any time from Settings.",
  annual: "Cancel any time from Settings.",
} as const;

/** The fine print under an upgrade dialog's plan options (Amelia,
    2026-12-18, from her Add more mockup): one short line, either period. */
export const PLAN_PICK_CANCEL_NOTE = "Cancel anytime in Settings.";

/** Studio's mark inside a book: the one we'd suggest, not the only way
    (Amelia, 2026-12-14). Pro keeps its own tagline beside it; telling a
    cook what Pro can't do read as pushy. */
export const STUDIO_BOOK_TAG = "Recommended";

/** What each plan is for, under its name on a plan card. */

export const PLAN_TAGLINE = {
  pro: "For faster, personalized printing",
  // What the cook gets: Pro's printing and cookbooks, as many as they like.
  // "Your own cookbook" read as one book (Amelia, 2026-12-18).
  studio: "Everything in Pro, plus cookbooks",
} as const;


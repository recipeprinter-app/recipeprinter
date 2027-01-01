import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * docs/keeping-work-safe.md, "One way in to each". Its rules hold because every
 * change to a cook's work goes through the module that keeps them. A second way
 * in works on the day it is written and skips them. When this fails, call the
 * module it names; don't add to the list.
 */
const ONE_WAY_IN: Array<{ what: string; pattern: RegExp; only: string[] }> = [
  { what: "writing an account's projects", pattern: /recipePrinterProjectPath|["'`]printProjects["'`]/, only: ["lib/printProjects.ts", "lib/firebase/recipePrinterPaths.ts"] },
  {
    what: "signing out",
    // anonymousSession ends the invisible session a cook never had.
    pattern: /import\s*\{[^}]*\bsignOut\b[^}]*\}\s*from\s*["']firebase\/auth["']/,
    only: ["lib/sessionEnd.ts", "lib/anonymousSession.ts"],
  },
  {
    what: "the browser's copies of a cook's work",
    pattern: /["'`]recipeprinter:(queue|project-meta|working-draft|working-base|working-owner|local-projects|project-index|owed-saves):/,
    only: ["lib/workingDraft.ts", "lib/localProjects.ts", "lib/projectIdentity.ts", "lib/owedSaves.ts"],
  },
];

/**
 * Every module that keeps something in the browser, by whose it is
 * (docs/keeping-work-safe.md, rules 10 and 11). A shared computer shows the
 * next person whatever is left here, so a new module goes in one of these
 * lists once its header says whose it is and what clears it:
 *
 * - WORK: someone's recipes, photos or projects. It names its account or its
 *   project and refuses anyone else's, and signing out clears or closes it
 *   (lib/accountWork.ts), or it is only ever written signed out.
 * - ACCOUNT: about a person but none of their work. Keyed by their uid, checked
 *   again with the server, or gone within the hour.
 * - DEVICE: about this browser. It would be fine on a stranger's screen.
 */
const KEPT_IN_BROWSER = {
  WORK: [
    "app/print/features/cookbook/useCardsAndCookbook.ts", "app/print/state/untouchedBook.ts", "lib/agreedVersion.ts",
    "lib/anonymousProjectAdoption.ts", "lib/collectionDraft.ts", "lib/guestDraft.ts",
    "lib/heldImports.ts", "lib/localPhotos.ts", "lib/localProjects.ts", "lib/localRecipeHistory.ts", "lib/owedSaves.ts",
    "lib/pendingImport.ts", "lib/project.ts", "lib/projectIdentity.ts", "lib/queue.ts", "lib/recipeChoice.ts", "lib/workOwner.ts",
    "lib/workingBase.ts", "lib/workingDraft.ts",
  ],
  ACCOUNT: [
    "components/ProCancelReasonCheck.tsx", "components/gift/GiftPage.tsx", "lib/analytics.ts", "lib/anonymousOwner.ts", "lib/authRedirect.ts",
    "lib/cookPilotSession.ts", "lib/cookbookUnlocks.ts", "lib/emailCodePending.ts", "lib/firebase/recipePrinterAccount.ts", "lib/gift.ts",
    "lib/importMeter.ts", "lib/importPackIntent.ts", "lib/ownSaveStamps.ts", "lib/partnerMenu.ts", "lib/proCancelAsked.ts",
    "lib/proUpgradeIntent.ts", "lib/projectCount.ts", "lib/promoCredit.tsx", "lib/purchaseAfterSignIn.ts", "lib/recipeLibrary.ts",
    "lib/recipePrinterPurchases.ts", "lib/rememberedStudio.ts", "lib/saveIntent.ts", "lib/sessionEnd.ts", "lib/signedOutAccounts.ts",
    "lib/useImportPackPurchase.ts",
  ],
  DEVICE: [
    "app/c/ContributorFlow.tsx", "app/projects/page.tsx", "components/GiftBanner.tsx", "components/InviteLanding.tsx", "components/SaleBanner.tsx",
    "components/print/ChapterAddSplit.tsx", "components/print/DeckPageCount.tsx", "components/print/SignInToSaveHintCard.tsx",
    "components/seo/PromoBanner.tsx", "lib/adTags.ts", "lib/affiliate.ts", "lib/arrival.ts", "lib/cardPlansTest.ts", "lib/collectionReferral.ts",
    "lib/contextualTip.ts",
    "lib/discountCode.ts", "lib/giftBanner.ts", "lib/homeSnow.ts", "lib/importCorrections.ts", "lib/paprikaLead.ts", "lib/persistedFaces.ts",
    "lib/printErrorRecovery.ts", "lib/printHandoff.ts", "lib/printPrimaryAction.ts", "lib/printSettings.ts", "lib/railWidth.ts",
    "lib/replaceIntent.ts", "lib/savedWorkReturn.ts", "lib/soloPrintCount.ts", "lib/websitePhotoCopy.ts",
  ],
  /** The shared ways in, which keep nothing of their own. */
  PLUMBING: ["lib/idb.ts", "lib/storage.ts"],
};
const KEEPS_IN_BROWSER =
  /\.setItem\(|\.setJson\(|\b(?:localStore|sessionStore)\??\.set\(|\bidbStore\(|\bindexedDB\s*\.open|\b(?:localStorage|sessionStorage)(?:\[|\.\w+ = )/;

/**
 * Every module that writes to the database or uploads a file. A new one is a
 * new way to lose or duplicate work: before adding it, read rules 4 to 9 and
 * 12, cover the failures in "Before shipping a change here", and give its
 * collection a rule and a rules test.
 */
const WRITES_TO_SERVER = [
  "app/print/state/collectionInbox.ts",
  "lib/anonymousProjectAdoption.ts", "lib/failedImportCapture.ts", "lib/feedback.ts", "lib/firebase/recipePrinterAccount.ts",
  "lib/gallerySubmissions.ts", "lib/linkedRecipeStore.ts", "lib/localRecipeHistory.ts", "lib/photoStorage.ts", "lib/printProjects.ts",
  "lib/proCancelAsked.ts", "lib/recipeLibrary.ts",
];
const SERVER_WRITE =
  /\b(?:setDoc|updateDoc|deleteDoc|addDoc|writeBatch|runTransaction|uploadBytes|uploadBytesResumable|uploadString|deleteObject)\b/;

const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const sources = ["app", "components", "lib"].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => ({ file: join(dir, file), text: readFileSync(join(dir, file), "utf8") })),
);

it("a cook's work is changed only through the modules that keep it safe", () => {
  for (const { what, pattern, only } of ONE_WAY_IN) {
    // Comments are only worth taking out of a file that matches with them in.
    const found = sources.filter(({ text }) => pattern.test(text) && pattern.test(code(text))).map(({ file }) => file);
    expect(found.filter((file) => !only.includes(file)), what).toEqual([]);
    expect(found.length, `${what}: the check still matches something`).toBeGreaterThan(0);
  }
});

const matching = (pattern: RegExp) => sources.filter(({ text }) => pattern.test(text) && pattern.test(code(text))).map(({ file }) => file).sort();

it("everything kept in the browser says whose it is", () => {
  const listed = Object.values(KEPT_IN_BROWSER).flat();
  expect(new Set(listed).size, "a module is in one list only").toBe(listed.length);
  expect(matching(KEEPS_IN_BROWSER), "decide whose it is and what clears it (KEPT_IN_BROWSER)").toEqual([...listed].sort());
});

it("every module that writes to the server is one that was made safe for it", () => {
  expect(matching(SERVER_WRITE), "read the rules first (WRITES_TO_SERVER)").toEqual([...WRITES_TO_SERVER].sort());
});

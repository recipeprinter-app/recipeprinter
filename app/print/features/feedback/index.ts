import { loadOnDemand } from "@/lib/loadOnDemand";

/** "Report a print problem" (the `feedback` feature, docs/print-architecture.md). Opened by a press, so it isn't in the page's first load. */
export const FeedbackDialog = loadOnDemand(() => import(/* webpackChunkName: "print-on-demand" */ "@/components/FeedbackButton").then((m) => m.FeedbackDialog));

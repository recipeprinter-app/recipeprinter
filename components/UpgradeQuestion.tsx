"use client";

import { useId, useState, type FormEvent } from "react";
import { pageContext } from "@/components/FeedbackButton";
import { submitPrinterFeedback } from "@/lib/feedback";

const QUESTION = "What almost stopped you from upgrading?";

/**
 * The one question in the welcome after a purchase, and the welcome's button.
 * Continue sends whatever is written and closes, in one press (Amelia,
 * 2026-12-30). It never waits for the send: a lost answer costs us an answer,
 * and isn't worth holding up someone who just paid.
 *
 * Answers land with the rest of the feedback (lib/feedback.ts), with the
 * question and the plan in the message so they read on their own there. They
 * take the values firestore.rules already allows, as the FAQ's questions do
 * (components/seo/FaqAskBar.tsx).
 */
export function UpgradeQuestion({ plan, onDone }: { plan: "pro" | "studio"; onDone: () => void }) {
  const id = useId();
  const [answer, setAnswer] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const written = answer.trim();
    if (written) {
      submitPrinterFeedback({
        type: "other",
        message: `${QUESTION} (${plan === "studio" ? "Studio" : "Pro"})\n\n${written}`,
        ...pageContext(),
      }).catch((error) => console.warn("RecipePrinter: could not send the upgrade answer", error));
    }
    onDone();
  }

  return (
    <form className="flex flex-col gap-cp-4" noValidate onSubmit={handleSubmit}>
      <div>
        <label className="field-label" htmlFor={id}>
          {QUESTION} <span className="font-normal text-ink-soft">Optional</span>
        </label>
        <textarea
          id={id}
          className="field"
          style={{ minHeight: 80, resize: "none" }}
          rows={2}
          maxLength={2000}
          placeholder="We'd love to hear your thoughts."
          value={answer}
          onChange={(event) => setAnswer(event.target.value)}
        />
      </div>
      <button type="submit" className="btn btn-primary w-full">
        Continue
      </button>
    </form>
  );
}

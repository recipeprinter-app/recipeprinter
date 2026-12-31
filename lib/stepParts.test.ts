import { describe, expect, it } from "vitest";
import { stripRichText } from "@/lib/richText";
import { endsStep, joinParts, longStep, partStart, splitStep, stepBreak, stepIndex, wholeStep } from "@/lib/stepParts";

const step = { step: 3, text: "Brown the **butter slowly. Watch it** closely. Add 2 cups flour 🍞 and stir.", section: "Dough" };
const plain = stripRichText(step.text);

describe("a step continued on the next face", () => {
  it("loses nothing and stays the same step, wherever it is cut", () => {
    for (let at = 1; at < plain.length; at++) {
      const [first, second] = splitStep(step, at)!;
      expect(stripRichText(first.text) + stripRichText(second.text)).toBe(plain);
      expect([first, second].map((part) => [part.step, part.section, wholeStep(part) === step])).toEqual([[3, "Dough", true], [3, "Dough", true]]);
      expect([partStart(first), partStart(second), endsStep(first), endsStep(second)]).toEqual([0, at, false, true]);
      const joined = joinParts([first, second]);
      expect(joined).toEqual([longStep(step)]);
      expect(joined[0].text).toBe(step.text);
      expect(stepIndex([{ step: 1, text: "x" }, step], second)).toBe(1);
    }
  });

  it("splits a part again, and joins only neighbours", () => {
    const [first, rest] = splitStep(step, 10)!;
    const [second, third] = splitStep(rest, 12)!;
    expect([first, second, third].map((part) => stripRichText(part.text)).join("")).toBe(plain);
    expect(joinParts([first, second, third])).toEqual([longStep(step)]);
    expect(joinParts([first, third])).toEqual([first, third]);
  });

  it("keeps bold on both sides of a cut inside it", () => {
    const [first, second] = splitStep(step, plain.indexOf("Watch"))!;
    expect(first.text).toContain("**butter slowly.**");
    expect(second.text).toContain("**Watch it**");
  });

  it("breaks after a sentence, then between words, never between an amount and its unit", () => {
    expect(stepBreak("Stir well. Add the milk and wait.", 20)).toBe("Stir well. ".length);
    expect(stepBreak("Stir. Add the milk and wait for it to thicken", 40)).toBe("Stir. Add the milk and wait for it to ".length);
    expect(stepBreak("Then whisk in 2 cups flour", 17)).toBe("Then whisk in ".length);
    expect(stepBreak("Donaudampfschiff", 5)).toBe(5);
    expect(stepBreak("aaaa🍞bbbb", 5)).toBe(4);
  });
});

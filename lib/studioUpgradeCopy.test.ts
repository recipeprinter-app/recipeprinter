import { describe, expect, test } from "vitest";
import { STUDIO_BENEFITS, STUDIO_DOWNLOAD_BENEFIT, STUDIO_INCLUDES_PRO_BENEFIT } from "@/lib/planBenefits";
import { isStudioTrigger, planForTrigger, STUDIO_TRIGGERS, studioUpgradeCopy } from "./studioUpgradeCopy";

describe("planForTrigger", () => {
  test("only Studio's triggers sell Studio", () => {
    for (const trigger of Object.values(STUDIO_TRIGGERS)) expect(planForTrigger(trigger)).toBe("studio");
    for (const trigger of ["print_button", "import_limit", "multi_recipe_found", "remove_branding"]) {
      expect(planForTrigger(trigger), trigger).toBe("pro");
    }
  });

  test("each Studio dialog lists all of the shared list, with what opened it first", () => {
    for (const trigger of Object.values(STUDIO_TRIGGERS)) {
      expect(isStudioTrigger(trigger)).toBe(true);
      // Collect recipes has a list of its own (below).
      if (trigger === STUDIO_TRIGGERS.collect) continue;
      expect(studioUpgradeCopy(trigger).studioLed!, trigger).toEqual(expect.arrayContaining([...STUDIO_BENEFITS]));
    }
    const first = (trigger: keyof typeof STUDIO_TRIGGERS) => studioUpgradeCopy(STUDIO_TRIGGERS[trigger]).studioLed![0];
    expect(first("cover")).toMatch(/cover/i);
    expect(first("chapters")).toBe(first("cover"));
    expect(first("download")).toMatch(/download/i);
  });

  test("Collect recipes' dialog leads with collecting and still says what else the plan is", () => {
    const list = studioUpgradeCopy(STUDIO_TRIGGERS.collect).studioLed!;
    expect(list[0]).toMatch(/collect/i);
    expect(list.some((line) => /unlimited.*cookbooks/i.test(line))).toBe(true);
    expect(list).toContain(STUDIO_DOWNLOAD_BENEFIT);
    expect(list.at(-1)).toBe(STUDIO_INCLUDES_PRO_BENEFIT);
  });
});

import { describe, expect, it } from "vitest";
import { moveByStep } from "@/lib/book/moveByStep";

const order = ["a", "b", "c", "d", "e"];
const land = (moving: string[], step: -1 | 1, shown?: string[]) => {
  const move = moveByStep(order, new Set(moving), step, shown && new Set(shown));
  if (!move) return null;
  const rest = order.filter((id) => !moving.includes(id));
  rest.splice(move.index, 0, ...order.filter((id) => moving.includes(id)));
  return rest.join("");
};

describe("moving recipes one place", () => {
  it("swaps with the neighbour, and stops at either end", () => {
    expect(land(["c"], -1)).toBe("acbde");
    expect(land(["c"], 1)).toBe("abdce");
    expect(land(["a"], -1)).toBeNull();
    expect(land(["e"], 1)).toBeNull();
    expect(moveByStep(order, new Set(["c"]), 1)).toEqual({ index: 3, place: 4, of: 5 });
  });

  it("carries several together, never dropping or repeating one", () => {
    expect(land(["b", "d"], -1)).toBe("bdace");
    expect(land(["b", "d"], 1)).toBe("acebd");
    expect(land(["d", "e"], 1)).toBeNull();
  });

  it("passes recipes a search is hiding, so every press shows", () => {
    expect(land(["e"], -1, ["b", "e"])).toBe("aebcd");
    expect(land(["b"], -1, ["b", "e"])).toBeNull();
  });
});

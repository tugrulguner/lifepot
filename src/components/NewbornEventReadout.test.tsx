// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { createBondHabitat } from "@/game/bond-habitat";
import NewbornEventReadout from "./NewbornEventReadout";

function readout(before: number, after: number) {
  const previous = createBondHabitat(9, "inherited", "scarce");
  const cell = previous.world.occupied.findIndex(Boolean);
  const organismId = previous.world.organismId[cell];
  const frame = structuredClone(previous);
  frame.world.generation++;
  previous.world.energy[cell] = before;
  frame.world.energy[cell] = after;
  const root = document.createElement("div");
  root.innerHTML = renderToStaticMarkup(<NewbornEventReadout previous={previous}
    follow={{ frame, organismId, cell, generation: frame.world.generation, status: "following" }} />);
  return root.querySelector('[aria-live="polite"]')!.textContent;
}

it("shows the small drop recorded for scarce seed 9, #169, generations 98–99", () => {
  const text = readout(86.54784393310547, 86.45256042480469);
  expect(text).toContain("Stored energy86.45");
  expect(text).toContain("↓ 86.55 → 86.45");
});

it("distinguishes small gains, changes below display precision and exact ties", () => {
  expect(readout(40.01, 40.04)).toContain("↑ 40.01 → 40.04");
  expect(readout(40, 40.001)).toContain("Up by less than 0.01");
  expect(readout(40, 39.999)).toContain("Down by less than 0.01");
  expect(readout(40, 40)).toContain("40.0 → 40.0");
});

import { expect, it } from "vitest";
import { offset } from "./family-microscope";

it("keeps a move, its origin and neighbours local across both seams", () => {
  expect(offset(2499, 0)).toEqual({ x: -1, y: -1 });
  expect(offset(0, 2499)).toEqual({ x: 1, y: 1 });
  expect(offset(2454, 2404)).toEqual({ x: 0, y: 1 });
  expect(offset(2404, 2404)).toEqual({ x: 0, y: 0 });
});

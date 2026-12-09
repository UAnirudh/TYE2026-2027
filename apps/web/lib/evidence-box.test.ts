import { describe, expect, it } from "vitest";
import { normaliseRotation, rotateEvidenceBox } from "./evidence-box";

const BOX = { x: 0.1, y: 0.2, width: 0.3, height: 0.05 };

function rounded(box: { x: number; y: number; width: number; height: number }) {
  return {
    x: Number(box.x.toFixed(4)),
    y: Number(box.y.toFixed(4)),
    width: Number(box.width.toFixed(4)),
    height: Number(box.height.toFixed(4)),
  };
}

describe("rotateEvidenceBox", () => {
  it("returns the same box at zero rotation, as a copy", () => {
    const result = rotateEvidenceBox(BOX, 0);
    expect(result).toEqual(BOX);
    expect(result).not.toBe(BOX);
  });

  it("rotates 90 degrees clockwise and keeps the box inside the page", () => {
    // A wide box near the top of the page becomes tall and lies at the right edge.
    expect(rounded(rotateEvidenceBox(BOX, 90))).toEqual({ x: 0.75, y: 0.1, width: 0.05, height: 0.3 });
    const result = rotateEvidenceBox(BOX, 90);
    expect(result.x).toBeGreaterThanOrEqual(0);
    expect(result.y).toBeGreaterThanOrEqual(0);
    expect(result.x + result.width).toBeLessThanOrEqual(1);
    expect(result.y + result.height).toBeLessThanOrEqual(1);
  });

  it("rotates 180 degrees to the opposite corner", () => {
    expect(rounded(rotateEvidenceBox(BOX, 180))).toEqual({ x: 0.6, y: 0.75, width: 0.3, height: 0.05 });
  });

  it("rotates 270 degrees to the left edge", () => {
    expect(rounded(rotateEvidenceBox(BOX, 270))).toEqual({ x: 0.2, y: 0.6, width: 0.05, height: 0.3 });
  });

  it("returns to the original box after four quarter turns", () => {
    let box = { ...BOX };
    for (let turn = 0; turn < 4; turn += 1) box = rotateEvidenceBox(box, 90);
    expect(rounded(box)).toEqual(BOX);
  });

  it("normalises rotation values", () => {
    expect(normaliseRotation(0)).toBe(0);
    expect(normaliseRotation(90)).toBe(90);
    expect(normaliseRotation(450)).toBe(90);
    expect(normaliseRotation(-90)).toBe(270);
    expect(normaliseRotation(37)).toBe(0);
  });
});

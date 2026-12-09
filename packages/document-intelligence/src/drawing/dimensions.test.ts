import { describe, expect, it } from "vitest";
import { parseDimension, scanDimensionAnnotations } from "./dimensions";
import type { DrawingTextBox } from "./types";

function expectParsed(raw: string) {
  const result = parseDimension(raw);
  if (result.status !== "parsed") throw new Error(`Expected "${raw}" to parse, but it was rejected: ${result.reason}`);
  return result;
}

function textBox(text: string, x: number, y: number, width: number): DrawingTextBox {
  return { text, x, y, width, height: 0.02 };
}

describe("parseDimension", () => {
  it("parses feet, inches, and a fractional inch without losing the original", () => {
    const result = expectParsed(`12'-6 1/2"`);
    expect(result.dimension.millimetres).toBeCloseTo(3822.7, 3);
    expect(result.dimension.display).toBe(`12'-6 1/2"`);
    expect(result.dimension.system).toBe("imperial");
    expect(result.dimension.imperial?.feet).toBe(12);
    expect(result.dimension.imperial?.inches).toBe(6.5);
    expect(result.dimension.imperial?.fractionNumerator).toBe(1);
    expect(result.dimension.imperial?.fractionDenominator).toBe(2);
    expect(result.dimension.raw).toBe(`12'-6 1/2"`);
  });

  it("normalises several common feet-and-inches spellings", () => {
    const values = [`12'-6"`, `12' 6"`, `12'6"`, `12' - 6"`, `12\u2019-6\u201d`].map(
      (raw) => expectParsed(raw).dimension.millimetres,
    );
    for (const value of values) expect(value).toBeCloseTo(3810, 3);
  });

  it("parses decimal feet", () => {
    const result = expectParsed("12.5'");
    expect(result.dimension.millimetres).toBeCloseTo(3810, 3);
    expect(result.dimension.display).toBe(`12'-6"`);
  });

  it("parses inches, including a mixed fraction written with a hyphen", () => {
    expect(expectParsed(`150"`).dimension.millimetres).toBeCloseTo(3810, 3);
    expect(expectParsed(`6 1/2"`).dimension.millimetres).toBeCloseTo(165.1, 3);
    expect(expectParsed(`6-1/2"`).dimension.millimetres).toBeCloseTo(165.1, 3);
    expect(expectParsed(`1/2"`).dimension.millimetres).toBeCloseTo(12.7, 3);
    expect(expectParsed(`3/8"`).dimension.millimetres).toBeCloseTo(9.525, 3);
  });

  it("parses feet-and-inches written with words", () => {
    expect(expectParsed("12 FT 6 IN").dimension.millimetres).toBeCloseTo(3810, 3);
    expect(expectParsed("6 INCHES").dimension.millimetres).toBeCloseTo(152.4, 3);
    expect(expectParsed("6 in").dimension.millimetres).toBeCloseTo(152.4, 3);
  });

  it("parses metric lengths and thousands separators", () => {
    expect(expectParsed("3810 mm").dimension.millimetres).toBeCloseTo(3810, 3);
    expect(expectParsed("381 cm").dimension.millimetres).toBeCloseTo(3810, 3);
    expect(expectParsed("3.81 m").dimension.millimetres).toBeCloseTo(3810, 3);
    expect(expectParsed("1,234 mm").dimension.millimetres).toBeCloseTo(1234, 3);
    expect(expectParsed("1/4 INCH").dimension.millimetres).toBeCloseTo(6.35, 3);
  });

  it("keeps zero and normalises inches of 12 or more with a note", () => {
    expect(expectParsed(`0'-0"`).dimension.millimetres).toBe(0);
    const result = expectParsed(`12'-18"`);
    expect(result.dimension.millimetres).toBeCloseTo(4114.8, 3);
    expect(result.dimension.display).toBe(`13'-6"`);
    expect(result.dimension.notes.join(" ")).toContain("12 or more");
  });

  it("rejects a bare number, a missing unit, an area, a ratio, and a negative value", () => {
    const cases = [
      "12",
      "12-6",
      "5.7 SQ FT",
      "6:12",
      `1/8" = 1'-0"`,
      "SLOPE 1/4 INCH PER FOOT",
      "ROOF PITCH 6:12",
      `-5'-0"`,
      `6/0"`,
      "unknown",
    ];
    for (const raw of cases) {
      const result = parseDimension(raw);
      expect(result.status, raw).toBe("rejected");
      if (result.status === "rejected") expect(result.reason.length, raw).toBeGreaterThan(5);
    }
  });

  it("rejects a value with trailing text rather than guessing which part is the dimension", () => {
    const result = parseDimension(`12'-6" APPROX`);
    expect(result.status).toBe("rejected");
  });

  it("keeps both values of a dual-unit annotation and reports a disagreement", () => {
    const agreeing = expectParsed(`12'-6" (3810 mm)`);
    expect(agreeing.alternates).toHaveLength(1);
    expect(agreeing.contradiction).toBe(false);
    expect(agreeing.dimension.millimetres).toBeCloseTo(3810, 3);
    expect(agreeing.alternates[0].millimetres).toBeCloseTo(3810, 3);

    const disagreeing = expectParsed(`12'-6" (3500 mm)`);
    expect(disagreeing.alternates).toHaveLength(1);
    expect(disagreeing.contradiction).toBe(true);
    expect(disagreeing.dimension.millimetres).toBeCloseTo(3810, 3);
    expect(disagreeing.alternates[0].millimetres).toBe(3500);
    expect(disagreeing.notes.join(" ")).toContain("differ");
  });

  it("keeps the primary value when the secondary value cannot be parsed", () => {
    const result = expectParsed(`12'-6" (about twelve feet)`);
    expect(result.alternates).toHaveLength(0);
    expect(result.contradiction).toBe(false);
    expect(result.notes.join(" ")).toContain("secondary");
  });
});

describe("scanDimensionAnnotations", () => {
  it("finds a labelled dimension and its evidence box", () => {
    const box = textBox(`FRONT SETBACK 12'-6"`, 0.1, 0.2, 0.5);
    const result = scanDimensionAnnotations([
      {
        lineIndex: 0,
        pageNo: 1,
        text: box.text,
        box,
        boxes: [box],
        method: "native_text",
      },
    ]);
    expect(result.annotations).toHaveLength(1);
    expect(result.annotations[0].raw).toBe(`12'-6"`);
    expect(result.annotations[0].label).toBe("FRONT SETBACK");
    expect(result.annotations[0].box).toEqual({ x: 0.1, y: 0.2, width: 0.5, height: 0.02 });
    expect(result.annotations[0].method).toBe("native_text");
  });

  it("unions split text runs on the same baseline", () => {
    const first = textBox("12'-", 0.1, 0.2, 0.1);
    const second = textBox(`6"`, 0.21, 0.2, 0.05);
    const result = scanDimensionAnnotations([
      {
        lineIndex: 0,
        pageNo: 1,
        text: `12'- 6"`,
        box: { x: 0.1, y: 0.2, width: 0.16, height: 0.02 },
        boxes: [first, second],
        method: "ocr_text",
      },
    ]);
    expect(result.annotations).toHaveLength(1);
    expect(result.annotations[0].raw).toBe(`12'- 6"`);
    expect(result.annotations[0].box).toEqual({ x: 0.1, y: 0.2, width: 0.16, height: 0.02 });
    expect(result.annotations[0].method).toBe("ocr_text");
  });

  it("reads every explicit dimension on a line", () => {
    const box = textBox(`LIVING ROOM 14'-6" x 18'-0"`, 0.1, 0.2, 0.6);
    const result = scanDimensionAnnotations([
      {
        lineIndex: 0,
        pageNo: 2,
        text: box.text,
        box,
        boxes: [box],
        method: "native_text",
      },
    ]);
    expect(result.annotations).toHaveLength(2);
    expect(result.annotations.map((annotation) => annotation.parse.status === "parsed" && annotation.parse.dimension.millimetres)).toEqual([
      4419.6, 5486.4,
    ]);
  });

  it("does not read a scale ratio, an angular bearing, an area, or an unlabelled code as a dimension", () => {
    const lines = [
      `SCALE: 1/8" = 1'-0"`,
      `N 45° 30' 00"`,
      "CLEAR OPENING 5.7 SQ FT",
      "INSULATION R-49",
      "SHEET: A-101 FLOOR PLAN",
    ].map((text, index) => ({
      lineIndex: index,
      pageNo: 1,
      text,
      box: textBox(text, 0.1, 0.1 + index * 0.05, 0.7),
      boxes: [textBox(text, 0.1, 0.1 + index * 0.05, 0.7)],
      method: "native_text" as const,
    }));
    const result = scanDimensionAnnotations(lines);
    expect(result.annotations).toHaveLength(0);
    expect(result.skippedRatioLines).toBe(1);
    expect(result.skippedBearingLines).toBe(1);
  });

  it("keeps a dual-unit annotation as one measurement", () => {
    const box = textBox(`SIDE SETBACK 12'-6" (3500 mm)`, 0.1, 0.2, 0.6);
    const result = scanDimensionAnnotations([
      {
        lineIndex: 0,
        pageNo: 1,
        text: box.text,
        box,
        boxes: [box],
        method: "native_text",
      },
    ]);
    expect(result.annotations).toHaveLength(1);
    expect(result.annotations[0].parse.status).toBe("parsed");
    if (result.annotations[0].parse.status === "parsed") {
      expect(result.annotations[0].parse.contradiction).toBe(true);
      expect(result.annotations[0].parse.alternates).toHaveLength(1);
    }
  });

  it("keeps the whole word unit instead of stopping at its first two letters", () => {
    const box = textBox("SIDING: FIBER CEMENT LAP, 7 INCH EXPOSURE", 0.1, 0.2, 0.6);
    const result = scanDimensionAnnotations([
      {
        lineIndex: 0,
        pageNo: 1,
        text: box.text,
        box,
        boxes: [box],
        method: "native_text",
      },
    ]);
    expect(result.annotations).toHaveLength(1);
    expect(result.annotations[0].raw).toBe("7 INCH");
    expect(result.annotations[0].label).toBe("FIBER CEMENT LAP");
  });

  it("reads a fraction with a word unit as one value", () => {
    const box = textBox("1/4 INCH", 0.1, 0.2, 0.6);
    const result = scanDimensionAnnotations([
      {
        lineIndex: 0,
        pageNo: 1,
        text: box.text,
        box,
        boxes: [box],
        method: "native_text",
      },
    ]);
    expect(result.annotations).toHaveLength(1);
    expect(result.annotations[0].raw).toBe("1/4 INCH");
    if (result.annotations[0].parse.status === "parsed") {
      expect(result.annotations[0].parse.dimension.millimetres).toBeCloseTo(6.35, 3);
    }
  });

  it("does not read a slope, pitch, or per-foot rate as a length", () => {
    const lines = ["SLOPE 1/4 INCH PER FOOT", "ROOF PITCH 6:12", "TRIM RATE 1/4 INCH PER FT"].map(
      (text, index) => {
        const box = textBox(text, 0.1, 0.1 + index * 0.05, 0.7);
        return {
          lineIndex: index,
          pageNo: 1,
          text,
          box,
          boxes: [box],
          method: "native_text" as const,
        };
      },
    );
    const result = scanDimensionAnnotations(lines);
    expect(result.annotations).toHaveLength(0);
    expect(result.skippedRatioLines).toBe(3);
  });
});

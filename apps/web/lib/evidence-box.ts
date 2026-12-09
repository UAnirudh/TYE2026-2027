/**
 * Rotate an evidence box so a highlight stays on its text when the viewer
 * rotates a PDF page. Inputs and outputs are fractions of the page, with the
 * origin at the top-left, matching the stored extraction coordinates.
 *
 * This is geometry only. It never changes the stored box, and it never infers a
 * missing coordinate.
 */

export interface EvidenceBoxGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Normalise any rotation to one of 0, 90, 180, 270 degrees. */
export function normaliseRotation(rotation: number): 0 | 90 | 180 | 270 {
  const wrapped = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  if (wrapped === 0 || wrapped === 90 || wrapped === 180 || wrapped === 270) return wrapped;
  return 0;
}

/**
 * PDF.js rotates the page clockwise. A point (x, y) in top-left page space maps
 * to (1 - y, x) after 90 degrees, so each edge of the box moves with it.
 */
export function rotateEvidenceBox(box: EvidenceBoxGeometry, rotation: number): EvidenceBoxGeometry {
  switch (normaliseRotation(rotation)) {
    case 90:
      return { x: 1 - (box.y + box.height), y: box.x, width: box.height, height: box.width };
    case 180:
      return { x: 1 - (box.x + box.width), y: 1 - (box.y + box.height), width: box.width, height: box.height };
    case 270:
      return { x: box.y, y: 1 - (box.x + box.width), width: box.height, height: box.width };
    default:
      return { ...box };
  }
}

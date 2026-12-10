import { describe, expect, it } from "vitest";
import { SIMULATION_SCENARIOS, generatePopulation } from "./population";

const AS_OF = new Date("2026-12-01T00:00:00.000Z");

describe("synthetic municipal population", () => {
  it("is deterministic for the same seed and date", () => {
    const first = generatePopulation({ applications: 100, seed: 42, asOf: AS_OF });
    const second = generatePopulation({ applications: 100, seed: 42, asOf: AS_OF });
    expect(second).toEqual(first);
  });

  it("changes when the seed changes", () => {
    const first = generatePopulation({ applications: 100, seed: 42, asOf: AS_OF });
    const second = generatePopulation({ applications: 100, seed: 43, asOf: AS_OF });
    expect(second.applications.map((application) => application.scenario)).not.toEqual(
      first.applications.map((application) => application.scenario),
    );
  });

  it("keeps the same scenario proportions at 100 and 2,000 applications", () => {
    const hundred = generatePopulation({ applications: 100, seed: 7, asOf: AS_OF });
    const thousand = generatePopulation({ applications: 2000, seed: 7, asOf: AS_OF });
    expect(hundred.applications).toHaveLength(100);
    expect(thousand.applications).toHaveLength(2000);
    expect(Object.values(hundred.scenarioCounts).reduce((total, count) => total + count, 0)).toBe(100);
    for (const scenario of SIMULATION_SCENARIOS) {
      expect(thousand.scenarioCounts[scenario]).toBe(hundred.scenarioCounts[scenario] * 20);
    }
  });

  it("generates unique applicant addresses and parcels", () => {
    const population = generatePopulation({ applications: 500, seed: 11, asOf: AS_OF });
    const parcels = new Set(population.applications.map((application) => application.property.parcelId));
    const addresses = new Set(population.applications.map((application) => application.property.addressLine1));
    expect(parcels.size).toBe(500);
    expect(addresses.size).toBe(500);
  });

  it("reuses some applicant accounts without losing determinism", () => {
    const population = generatePopulation({ applications: 100, seed: 13, asOf: AS_OF });
    const emails = population.applications.map((application) => application.applicant.email);
    expect(new Set(emails).size).toBeLessThan(emails.length);
    expect(population.applications.some((application) => application.applicant.isReturning)).toBe(true);
  });

  it("ages drawing revisions from the supplied date", () => {
    const population = generatePopulation({ applications: 5, seed: 3, asOf: AS_OF });
    for (const application of population.applications) {
      expect(application.drawing.revisionDate < "2026-12-01").toBe(true);
      expect(application.drawing.staleRevisionDate < "2025-12-01").toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  REQUEST_CATEGORIES,
  SERVICE_REQUEST_TRANSITIONS,
  classifyServiceRequest,
} from "./service-request-catalog";

describe("311 classification", () => {
  it("suggests a category from description keywords without overriding resident facts", () => {
    const result = classifyServiceRequest(
      "A deep pothole is swallowing the bike lane near the school crossing.",
      "other",
      true,
    );
    expect(result.category).toBe("pothole");
    expect(result.confidence).toBe("rule_match");
    expect(result.departmentCode).toBe("PW");
    expect(result.matched).toContain("pothole");
  });

  it("keeps the resident's category when there is no keyword signal", () => {
    const result = classifyServiceRequest("Something odd is happening near the corner.", "other", false);
    expect(result.category).toBe("other");
    expect(result.confidence).toBe("resident_selected");
    expect(result.priority).toBe("normal");
  });

  it("raises a priority suggestion only for explicit safety language", () => {
    const result = classifyServiceRequest(
      "The streetlight is out and children walk to school here in the dark.",
      "streetlight",
      true,
    );
    expect(result.priority).toBe("urgent");
  });
});

describe("311 status policy", () => {
  it("does not allow submitted to jump straight to closed", () => {
    expect(SERVICE_REQUEST_TRANSITIONS.submitted).not.toContain("closed");
  });

  it("treats closed and rejected as terminal", () => {
    expect(SERVICE_REQUEST_TRANSITIONS.closed).toEqual([]);
    expect(SERVICE_REQUEST_TRANSITIONS.rejected).toEqual([]);
  });

  it("only uses defined category keys", () => {
    const keys = new Set(REQUEST_CATEGORIES.map((category) => category.key));
    expect(keys.size).toBe(REQUEST_CATEGORIES.length);
    expect(keys.has("pothole")).toBe(true);
  });
});

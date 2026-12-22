import { buildDashboardSummary } from "@/lib/dashboard/dashboardSummary";

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  buildExecutiveConfidenceMatrix,
} from "@/lib/orchestrator/executiveConfidenceMatrix";

import {
  buildExecutiveSessionSummary,
} from "@/lib/session/executiveSessionEngine";

import {
  buildExecutiveDemo,
} from "@/lib/demo/buildExecutiveDemo";

import AIMorningBriefing from
  "@/components/morning/AIMorningBriefing";

const valid = {
  historicalConfidence: 80,
  dnaConfidence: 94,
  forecastConfidence: 90,
  learningConfidence: 96,
};

describe("Executive confidence", () => {
  it("averages four independent confidence inputs", () => {
    const result = buildExecutiveConfidenceMatrix(valid);

    expect(result.overallConfidence).toBe(90);
    expect(result.level).toBe("High");
  });

  it.each([0, 100])(
    "accepts the valid boundary score %s",
    (score) => {
      const result = buildExecutiveConfidenceMatrix({
        historicalConfidence: score,
        dnaConfidence: score,
        forecastConfidence: score,
        learningConfidence: score,
      });

      expect(result.overallConfidence).toBe(score);
    }
  );

  it.each([
    undefined,
    null,
    NaN,
    Infinity,
    -1,
    101,
  ])("rejects unavailable or invalid input %s", (score) => {
    const result = buildExecutiveConfidenceMatrix({
      ...valid,
      forecastConfidence: score,
    });

    expect(result.overallConfidence).toBeNull();
    expect(result.level).toBe("Unavailable");
  });

  it("requires historical confidence", () => {
    const result = buildExecutiveConfidenceMatrix({
      ...valid,
      historicalConfidence: undefined,
    });

    expect(result.overallConfidence).toBeNull();
  });

  it("reproduces the actual demo without NaN", () => {
    const demo = buildExecutiveDemo();

    expect(demo.confidence.overallConfidence).toBeNull();
    expect(demo.confidence.level).toBe("Unavailable");
  });

  it("does not fabricate a stable confidence change", () => {
    const session = buildExecutiveSessionSummary({
      previousTrust: 89,
      currentTrust: 95,
      previousConfidence: 95,
      currentConfidence: null,
      completedMission: "Governance Verification",
      newOpportunityValue: 0,
      nextMission: "Supplier Verification",
    });

    expect(session.trustChange).toBe(6);
    expect(session.confidenceChange).toBeNull();
    expect(session.summary).toContain(
      "Executive confidence change is unavailable"
    );
    expect(session.summary).not.toContain("stable at 0%");
  });

  it("preserves valid confidence movement", () => {
    const session = buildExecutiveSessionSummary({
      previousTrust: 89,
      currentTrust: 95,
      previousConfidence: 90,
      currentConfidence: 97,
      completedMission: "",
      newOpportunityValue: 0,
      nextMission: "",
    });

    expect(session.confidenceChange).toBe(7);
  });

  it("renders the actual Morning Briefing honestly", () => {
    const summary = buildDashboardSummary({
      viewerName: "QA Administrator",
      organizationName: "QA Organisation",
      documentsCount: 1,
      assessmentsCount: 0,
      records: [],
    });

    const html = renderToStaticMarkup(
      createElement(AIMorningBriefing, { summary })
    );

    expect(html).not.toContain("NaN%");
    expect(html).not.toContain("null%");
    expect(html).toContain("Unavailable");
    expect(html).toContain("QA Administrator");
    expect(html).toContain("QA Organisation");
    expect(html).not.toContain("Simphiwe");
    expect(html).not.toContain("R18");

  });
});

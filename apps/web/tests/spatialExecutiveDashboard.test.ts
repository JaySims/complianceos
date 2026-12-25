import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AIMorningBriefing from "@/components/morning/AIMorningBriefing";
import { buildDashboardSummary, type DashboardSummary } from "@/lib/dashboard/dashboardSummary";

const summary = buildDashboardSummary({
  viewerName: "QA Administrator",
  organizationName: "QA Organisation",
  documentsCount: 0,
  assessmentsCount: 0,
  records: [],
  assessmentPreview: { state: "empty", total: 0, entries: [] },
});

function render(value: DashboardSummary) {
  return renderToStaticMarkup(createElement(AIMorningBriefing, { summary: value }));
}

describe("Spatial Intelligence executive dashboard", () => {
  it("renders the actual empty organisation and established navigation", () => {
    const html = render(summary);
    expect(html).toContain("QA Administrator");
    expect(html).toContain("QA Organisation");
    expect(html).toContain("Evidence landscape");
    expect(html).toContain("Documents recorded");
    expect(html).toContain("Assessments recorded");
    expect(html).toContain(`0 of ${summary.totalTasks}`);
    expect(html).toContain("No authoritative framework assessments are established.");
    expect(html).toContain("Digital Trust");
    expect(html).toContain("Executive Confidence");
    expect(html).toContain("Unavailable");
    expect(html).toContain('href="/dashboard/documents"');
    expect(html).toContain('href="/workspace/compliance"');
    for (const workflow of summary.workflows) {
      expect(html).toContain(`href="${workflow.route}"`);
    }
    expect(html.match(/<progress\b/g)).toHaveLength(summary.workflows.length);
    expect(html).not.toContain("NaN%");
  });

  it("renders actual nonzero counts and genuine workflow percentages", () => {
    const populated = buildDashboardSummary({
      viewerName: "QA Administrator",
      organizationName: "QA Organisation",
      documentsCount: 23,
      assessmentsCount: 7,
      records: [{
        workflowId: "governance",
        completedStepIds: ["company-registration", "director-information"],
        progress: 50,
        completed: false,
      }],
    });
    const html = render(populated);
    expect(html).toContain(">23</strong>");
    expect(html).toContain(">7</strong>");
    expect(html).toContain("50%");
    expect(html).toContain("Ownership Structure");
    expect(html).toContain(`2 of ${populated.totalTasks}`);
  });

  it("does not substitute zero for unknown or inconsistent task records", () => {
    const invalid = buildDashboardSummary({
      viewerName: "QA Administrator",
      organizationName: "QA Organisation",
      documentsCount: 0,
      assessmentsCount: 0,
      records: [{
        workflowId: "governance",
        completedStepIds: ["company-registration"],
        progress: 100,
        completed: true,
      }],
    });
    const html = render(invalid);
    expect(invalid.completedTasks).toBeNull();
    expect(html).toContain("Some recorded progress requires review.");
    expect(html).toContain("Saved progress requires review.");
    expect(html.match(/<progress\b/g)).toHaveLength(
      invalid.workflows.filter((workflow) => workflow.progress !== null).length
    );
    expect(html).not.toContain(`0 of ${invalid.totalTasks}`);
    expect(html).not.toContain("null%");
    expect(html).not.toContain("NaN%");
  });

  it.each([
    ["restricted", "Assessment results are unavailable to your current role."],
    ["unavailable", "Authoritative assessment results could not be retrieved."],
  ] as const)("keeps the %s assessment state explicit", (state, message) => {
    const html = render({
      ...summary,
      assessmentPreview: { state, total: null, entries: [] },
    });
    expect(html).toContain(message);
    expect(html).not.toContain("Assessment compliance score");
    expect(html).not.toContain("No authoritative framework assessments are established.");
  });

  it("preserves zero, unknown, historical and failed assessment results", () => {
    const html = render({
      ...summary,
      assessmentPreview: {
        state: "ready",
        total: 4,
        entries: [
          {
            frameworkId: "live-framework",
            frameworkName: "QA live framework",
            frameworkVersion: "1.0",
            state: "available",
            assessmentTitle: "QA live assessment",
            mode: "LIVE",
            score: 0,
            coveragePercentage: null,
          },
          {
            frameworkId: "historical-framework",
            frameworkName: "QA historical framework",
            frameworkVersion: null,
            state: "available",
            assessmentTitle: "QA historical assessment",
            mode: "HISTORICAL",
            score: 65,
            coveragePercentage: null,
          },
          {
            frameworkId: "unavailable-framework",
            frameworkName: "QA unavailable framework",
            frameworkVersion: null,
            state: "unavailable",
          },
        ],
      },
    });
    expect(html).toContain("QA live framework");
    expect(html).toContain("Live assessment");
    expect(html).toContain(">0%</strong>");
    expect(html).toContain("Applicability coverage");
    expect(html).toContain("Historical assessment snapshot");
    expect(html).toContain("65%");
    expect(html).toContain("Assessment result unavailable.");
    expect(html).toContain("established framework assessments.");
    expect(html).toContain("They do not establish organisation-wide regulatory compliance.");
    expect(html).not.toContain("null%");
  });

  it("does not assert all tasks are done when all records are unavailable", () => {
    const html = render({
      ...summary,
      completedTasks: null,
      workflows: summary.workflows.map((workflow) => ({
        ...workflow,
        progress: null,
        completedSteps: null,
        nextTask: null,
      })),
    });
    expect(html).toContain('href="#executive-task-progress"');
    expect(html).toContain("Some saved progress requires review");
    expect(html).not.toContain("All tasks self-reported as done.");
    expect(html).not.toContain("<progress");
  });
});

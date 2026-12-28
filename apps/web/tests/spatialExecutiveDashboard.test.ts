import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/dashboard/page";
import {
  getBrowserGreeting,
  getServerGreeting,
  subscribeWorkspaceGreeting,
} from "@/lib/workspace/workspaceGreeting";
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
    expect(html).toContain("Welcome, QA Administrator");
    expect(html).toContain("QA Organisation");
    expect(html).toContain("See further. Decide with confidence.");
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

describe("Integrated executive experience", () => {
  it("renders a neutral loading state before organisation data arrives", () => {
    const html = renderToStaticMarkup(createElement(DashboardPage));
    expect(html).toContain('role="status"');
    expect(html).toContain("spatial-dashboard-state");
    expect(html).toContain("Loading organisation data");
    expect(html).not.toContain("Evidence landscape");
  });

  it.each([
    [0, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [17, "Good afternoon"],
    [18, "Good evening"],
    [23, "Good evening"],
  ] as const)("uses the viewer's local hour %i", (hour, greeting) => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 11, 28, hour, 0, 0));
      expect(getBrowserGreeting()).toBe(greeting);
      expect(getServerGreeting()).toBe("Welcome");
    } finally {
      vi.useRealTimers();
    }
  });

  it("rechecks the greeting on time changes and returning to the tab, then cleans up", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 28, 11, 59, 0));
    const browserWindow = Object.assign(new EventTarget(), {
      setInterval: globalThis.setInterval,
      clearInterval: globalThis.clearInterval,
    });
    const browserDocument = new EventTarget();
    vi.stubGlobal("window", browserWindow);
    vi.stubGlobal("document", browserDocument);

    const seen: string[] = [];
    const unsubscribe = subscribeWorkspaceGreeting(() => {
      seen.push(getBrowserGreeting());
    });

    try {
      vi.advanceTimersByTime(60_000);
      expect(seen).toEqual(["Good afternoon"]);

      vi.setSystemTime(new Date(2026, 11, 28, 18, 0, 0));
      browserWindow.dispatchEvent(new Event("focus"));
      expect(seen.at(-1)).toBe("Good evening");

      vi.setSystemTime(new Date(2026, 11, 29, 8, 0, 0));
      browserDocument.dispatchEvent(new Event("visibilitychange"));
      expect(seen.at(-1)).toBe("Good morning");

      browserWindow.dispatchEvent(new Event("pageshow"));
      expect(seen).toHaveLength(4);

      unsubscribe();
      browserWindow.dispatchEvent(new Event("focus"));
      browserWindow.dispatchEvent(new Event("pageshow"));
      browserDocument.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(60_000);
      expect(seen).toHaveLength(4);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      unsubscribe();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

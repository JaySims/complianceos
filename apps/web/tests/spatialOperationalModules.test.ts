import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import DocumentsPage from "@/app/dashboard/documents/page";
import ComplianceWorkspace from "@/components/compliance/ComplianceWorkspace";
import EvidenceWorkspace from "@/components/compliance/EvidenceWorkspace";
import ExecutiveWorkflowRenderer from "@/components/workflows/ExecutiveWorkflowRenderer";
import ExecutiveWorkflowPage from "@/components/workflows/ExecutiveWorkflowPage";
import { getExecutiveWorkflow } from "@/lib/workflows/executiveWorkflowDefinitions";

describe("Spatial operational module presentation", () => {
  it("renders the document vault with its real upload constraints and a loading register", () => {
    const html = renderToStaticMarkup(createElement(DocumentsPage));
    expect(html).toContain("op-vault-grid");
    expect(html).toContain("Document vault");
    expect(html).toContain("Trust begins with evidence.");
    expect(html).toContain("Your documents");
    expect(html).toContain("Maximum 25 MB");
    expect(html).toContain("Uploaded documents remain pending");
    expect(html).toContain('aria-label="Choose a compliance document"');
    expect(html).toMatch(/<label[^>]*for="documentType"[^>]*>/);
    expect(html).toMatch(/<select[^>]*id="documentType"[^>]*>/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled[^>]*>/);
    expect(html).toContain("Loading your documents");
    expect(html).not.toContain("No documents uploaded yet");
    expect(html).not.toContain("Verify document");
  });

  it("distinguishes a loading framework portfolio from an empty or scored assessment", () => {
    const html = renderToStaticMarkup(createElement(ComplianceWorkspace));
    expect(html).toContain("op-compliance-grid");
    expect(html).toContain("Turn complexity into clarity.");
    expect(html).toContain("Authoritative compliance portfolio");
    expect(html).toContain("Establish a compliance framework");
    expect(html).toContain("Loading compliance frameworks");
    expect(html).toContain("Loading available compliance frameworks");
    expect(html).toContain("Authoritative assessment");
    expect(html).toContain("Select an authoritative compliance framework");
    expect(html).not.toContain("Compliance Score");
    expect(html).not.toContain("No authoritative compliance frameworks are currently established.");
    expect(html.match(/<main\b/g)).toHaveLength(1);
    expect(html).not.toContain("Back to Executive Workspace");
    expect(html).not.toContain("Back to executive overview");
  });

  it("keeps historical evidence read-only even with supplied mutation permissions", () => {
    const html = renderToStaticMarkup(createElement(EvidenceWorkspace, {
      assessmentId: "historical-test",
      historical: true,
      requirements: [],
      permissions: { canSubmit: true, canReview: true },
      onChanged: () => undefined,
    }));
    expect(html).toContain("Historical assessment");
    expect(html).toContain("evidence is read-only.");
    expect(html).not.toContain("Submit supporting evidence");
    expect(html).not.toContain("Verify evidence");
  });

  it.each(["governance", "compliance", "funding", "procurement"] as const)(
    "renders the actual %s tasks and progress without verified-compliance claims",
    (workflowId) => {
      const workflow = getExecutiveWorkflow(workflowId);
      const html = renderToStaticMarkup(createElement(ExecutiveWorkflowRenderer, {
        workflow,
        completedStepIds: [workflow.steps[0].id],
      }));
      const progress = Math.round(100 / workflow.steps.length);
      expect(html).toContain(workflow.title);
      const expectedMessage = {
        governance: "Strong businesses are built on strong foundations.",
        compliance: "Track internal compliance review tasks.",
        funding: "Prepare today. Grow tomorrow.",
        procurement: "Be ready when opportunity arrives.",
      }[workflowId];
      expect(html).toContain(expectedMessage);
      expect(html).toContain(workflow.estimatedCompletion);
      expect(html).toContain(`1 of ${workflow.steps.length}`);
      expect(html).toContain(`${progress}%`);
      expect(html).toMatch(/<progress[^>]*aria-label="Self-reported task progress"[^>]*>/);
      expect(html).toContain("Self-reported tasks are not verified compliance");
      expect(html).toContain("do not establish a Digital Trust increase");
      expect(html.match(/data-completed="true"/g)).toHaveLength(1);
      expect(html.match(/data-completed="false"/g)).toHaveLength(workflow.steps.length - 1);
      expect(html.match(/<button[^>]*disabled[^>]*>/g)).toHaveLength(1);
      for (const step of workflow.steps) expect(html).toContain(step.title);
      expect(html).not.toContain("NaN%");
    }
  );

  it("disables every workflow task while saving and labels completed tasks as self-reported", () => {
    const workflow = getExecutiveWorkflow("governance");
    const html = renderToStaticMarkup(createElement(ExecutiveWorkflowRenderer, {
      workflow,
      completedStepIds: workflow.steps.map(step => step.id),
      saving: true,
    }));
    expect(html).toContain("100%");
    expect(html).toContain(`${workflow.steps.length} of ${workflow.steps.length}`);
    expect(html.match(/<button[^>]*disabled[^>]*>/g)).toHaveLength(workflow.steps.length);
    expect(html).not.toContain("Mark done");
    const pending = renderToStaticMarkup(createElement(ExecutiveWorkflowRenderer, {
      workflow,
      saving: true,
    }));
    expect(pending.match(/<button[^>]*disabled[^>]*>/g)).toHaveLength(workflow.steps.length);
    expect(pending).toContain("0%");
  });

  it("does not show fabricated task progress before the saved checklist is loaded", () => {
    const html = renderToStaticMarkup(createElement(ExecutiveWorkflowPage, {
      workflowId: "funding",
    }));
    expect(html).toContain('data-workflow="funding"');
    expect(html).toContain("Loading saved checklist");
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain("Back to executive overview");
    expect(html).not.toContain('href="/workspace"');
    expect(html).not.toContain("<progress");
    expect(html).not.toContain("Mark done");
  });
});

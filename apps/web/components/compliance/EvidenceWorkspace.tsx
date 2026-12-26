"use client";

import React, { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { sendEvidenceMutation } from "@/lib/compliance/evidenceWorkspaceClient";

export type EvidenceRequirement = {
  id: string;
  code: string;
  title: string;
  applicability: "APPLICABLE" | "NOT_APPLICABLE" | "UNDETERMINED" | "UNKNOWN";
};

type VaultDocument = {
  id: string;
  fileName: string;
  status: string;
};

type EvidenceItem = {
  id: string;
  assessmentId: string;
  title: string;
  status: string;
  notes: string | null;
  document: VaultDocument | null;
  requirement: {
    id: string;
    title: string;
    active: boolean;
  } | null;
};

type Props = {
  assessmentId: string;
  historical: boolean;
  requirements: EvidenceRequirement[];
  permissions: {
    canSubmit: boolean;
    canReview: boolean;
  };
  onChanged: (message: string) => void;
};

const inputClass =
  "op-input";

const buttonClass =
  "op-button op-primary";

function downloadPath(id: string) {
  return `/api/documents/${encodeURIComponent(id)}/download`;
}

function applicabilityLabel(value: EvidenceRequirement["applicability"]) {
  switch (value) {
    case "APPLICABLE": return "Applicable";
    case "NOT_APPLICABLE": return "Not applicable";
    case "UNDETERMINED": return "Undetermined";
    default: return "Unavailable";
  }
}

export default function EvidenceWorkspace({
  assessmentId,
  historical,
  requirements,
  permissions,
  onChanged,
}: Props) {
  const canSubmit = !historical && permissions.canSubmit;
  const canReview = !historical && permissions.canReview;

  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [records, setRecords] = useState<EvidenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [requirementId, setRequirementId] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");

  const [reviewId, setReviewId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");

  const mutationLock = useRef(false);
  const mounted = useRef(false);

  const eligibleRequirements = requirements.filter(
    requirement =>
      requirement.applicability === "APPLICABLE" ||
      requirement.applicability === "UNDETERMINED"
  );

  useEffect(() => {
    mounted.current = true;

    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setLoadError(null);
      setRecords([]);
      setDocuments([]);

      try {
        const evidenceResponse = await fetch(
          `/api/compliance/evidence?assessmentId=${encodeURIComponent(assessmentId)}`,
          {
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const evidenceData = await evidenceResponse.json();

        if (
          !evidenceResponse.ok ||
          evidenceData.success !== true ||
          evidenceData.assessment?.id !== assessmentId ||
          !Array.isArray(evidenceData.evidence) ||
          !evidenceData.evidence.every(
            (item: EvidenceItem) => item.assessmentId === assessmentId
          )
        ) {
          throw new Error("Unable to load the authorised evidence register.");
        }

        let vault: VaultDocument[] = [];

        if (canSubmit) {
          const response = await fetch("/api/documents", {
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          });

          const data = await response.json();

          if (!response.ok || !Array.isArray(data.documents)) {
            throw new Error("Unable to load the private document vault.");
          }

          vault = data.documents;
        }

        if (!controller.signal.aborted) {
          setRecords(evidenceData.evidence);
          setDocuments(vault);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load evidence."
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();

    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [assessmentId, canSubmit]);

  async function mutate(path: string, body: Record<string, unknown>) {
    if (mutationLock.current || loading || loadError) return;

    mutationLock.current = true;
    setBusy(true);
    setMutationError(null);

    let refreshRequested = false;

    try {
      const outcome = await sendEvidenceMutation(path, body);

      if (!mounted.current) return;

      if (outcome.kind === "REJECTED") {
        setMutationError(outcome.message);
      } else {
        refreshRequested = true;
        onChanged(outcome.message);
      }
    } finally {
      if (!refreshRequested) {
        mutationLock.current = false;
        if (mounted.current) setBusy(false);
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      !canSubmit ||
      !eligibleRequirements.some(item => item.id === requirementId) ||
      !documents.some(item => item.id === documentId) ||
      !title.trim()
    ) return;

    await mutate("/api/compliance/evidence", {
      assessmentId,
      requirementId,
      documentId,
      title: title.trim(),
      notes: notes.trim() || null,
    });
  }

  async function review(item: EvidenceItem, decision: "VERIFIED" | "REJECTED") {
    if (
      !canReview ||
      item.assessmentId !== assessmentId ||
      item.id !== reviewId ||
      !reviewNotes.trim()
    ) return;

    if (
      decision === "VERIFIED" &&
      (!item.document || !item.requirement?.active ||
        !eligibleRequirements.some(req => req.id === item.requirement?.id))
    ) return;

    if (!window.confirm(
      decision === "VERIFIED"
        ? "Confirm that you have inspected this document and reviewed its relevance to the requirement."
        : "Confirm that this evidence should be rejected."
    )) return;

    await mutate(
      `/api/compliance/evidence/${encodeURIComponent(item.id)}/decision`,
      { decision, notes: reviewNotes.trim() }
    );
  }

  return (
    <section className="op-panel op-evidence">
      <header>
        <h2 className="op-panel-title">Compliance evidence</h2>
        <p className="op-description">
          Evidence is reviewed separately from checklist completion.
        </p>
      </header>

      {historical ? (
        <p className="op-description">
          Historical assessment — evidence is read-only.
        </p>
      ) : (
        <div className="space-y-3">
          <h3 className="op-subheading">Assessment requirements</h3>

          {requirements.length === 0 ? (
            <p className="op-description">No active requirements returned.</p>
          ) : (
            <ul className="op-requirements">
              {requirements.map(item => (
                <li key={item.id} className="op-requirement">
                  <div>
                    <p className="op-description">{item.code}</p>
                    <p className="font-medium">{item.title}</p>
                  </div>
                  <span className="op-description">
                    {applicabilityLabel(item.applicability)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {loading ? (
        <p role="status" className="op-description">Loading evidence...</p>
      ) : loadError ? (
        <p role="alert" className="op-notice op-notice-error">{loadError}</p>
      ) : (
        <>
          {canSubmit && (
            <form onSubmit={submit} className="op-form op-evidence-form">
              <h3 className="op-subheading">Submit supporting evidence</h3>

              <label className="block">
                <span className="op-label">Requirement</span>
                <select
                  required
                  disabled={busy}
                  value={requirementId}
                  onChange={event => setRequirementId(event.target.value)}
                  className={inputClass}
                >
                  <option value="">Select a requirement</option>
                  {eligibleRequirements.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.code} — {item.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="op-label">Private vault document</span>
                <select
                  required
                  disabled={busy}
                  className={inputClass}
                  value={documentId}
                  onChange={event => setDocumentId(event.target.value)}
                >
                  <option value="">Select a document</option>
                  {documents.map(document => (
                    <option key={document.id} value={document.id}>
                      {document.fileName}
                    </option>
                  ))}
                </select>
              </label>

              {documents.length === 0 && (
                <Link href="/dashboard/documents" className="op-link">
                  Open document vault
                </Link>
              )}

              <label className="block">
                <span className="op-label">Evidence title</span>
                <input
                  required
                  maxLength={200}
                  disabled={busy}
                  className={inputClass}
                  value={title}
                  onChange={event => setTitle(event.target.value)}
                />
              </label>

              <label className="block">
                <span className="op-label">Supporting notes</span>
                <textarea
                  maxLength={4000}
                  disabled={busy}
                  className={inputClass}
                  value={notes}
                  onChange={event => setNotes(event.target.value)}
                />
              </label>

              <button
                type="submit"
                className={buttonClass}
                disabled={
                  busy ||
                  !requirementId ||
                  !documentId ||
                  !title.trim() ||
                  eligibleRequirements.length === 0
                }
              >
                {busy ? "Saving..." : "Submit evidence"}
              </button>
            </form>
          )}

          <div className="space-y-4">
            <h3 className="op-subheading">Evidence register</h3>

            {records.length === 0 ? (
              <p className="op-description">No evidence recorded for this assessment.</p>
            ) : records.map(item => (
              <article key={item.id} className="op-record op-evidence-record">
                <div className="op-record-heading">
                  <h4 className="op-subheading">{item.title}</h4>
                  <span className="op-status op-neutral-status">{item.status}</span>
                </div>

                <p className="op-description">
                  {item.requirement?.title ?? "Requirement unavailable"}
                </p>

                {item.document ? (
                  <a
                    href={downloadPath(item.document.id)}
                    className="op-link underline"
                  >
                    Download {item.document.fileName}
                  </a>
                ) : (
                  <p className="op-description">Linked document unavailable.</p>
                )}

                {item.notes && <p className="op-description">{item.notes}</p>}

                {canReview && (
                  <button
                    type="button"
                    disabled={busy}
                    className="op-button op-secondary"
                    onClick={() => {
                      setReviewId(item.id);
                      setReviewNotes("");
                      setMutationError(null);
                    }}
                  >
                    Review evidence
                  </button>
                )}

                {canReview && reviewId === item.id && (
                  <div className="op-review-form">
                    <p className="op-description">
                      Inspect the document and its relevance before making a decision.
                    </p>

                    <label className="block">
                      <span className="op-label">Review notes</span>
                      <textarea
                        disabled={busy}
                        maxLength={4000}
                        className={inputClass}
                        value={reviewNotes}
                        onChange={event => setReviewNotes(event.target.value)}
                      />
                    </label>

                    <div className="op-button-row">
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={
                          busy ||
                          !reviewNotes.trim() ||
                          item.status === "VERIFIED" ||
                          !item.document ||
                          !item.requirement?.active ||
                          !eligibleRequirements.some(req => req.id === item.requirement?.id)
                        }
                        onClick={() => void review(item, "VERIFIED")}
                      >
                        Verify evidence
                      </button>

                      <button
                        type="button"
                        className="op-button op-danger"
                        disabled={busy || !reviewNotes.trim() || item.status === "REJECTED"}
                        onClick={() => void review(item, "REJECTED")}
                      >
                        Reject evidence
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        </>
      )}

      {mutationError && (
        <p role="alert" className="op-notice op-notice-error">{mutationError}</p>
      )}
    </section>
  );
}

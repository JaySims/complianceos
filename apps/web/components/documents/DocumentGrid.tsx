
"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Download, RefreshCw } from "lucide-react";

type DocumentRecord = {
  id: string;
  documentType: string;
  fileName: string;
  fileSize: number | null;
  mimeType: string | null;
  verified: boolean;
  status: "PENDING" | "VERIFIED" | "REJECTED" | "EXPIRED";
  issuedAt: string | null;
  expiresAt: string | null;
  verifiedAt: string | null;
  uploadedAt: string;
  updatedAt: string;
};

type DocumentsResponse = {
  documents?: DocumentRecord[];
  canReviewDocuments?: boolean;
  error?: string;
};

type DocumentGridProps = {
  refreshKey: number;
};

function formatFileSize(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes)) {
    return "Size unavailable";
  }

  if (bytes < 1024) {
    return `${bytes} bytes`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat("en-ZA", {
    dateStyle: "medium",
  }).format(date);
}

function getStatusClasses(status: DocumentRecord["status"]) {
  switch (status) {
    case "VERIFIED":
      return "bg-green-100 text-green-800";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    case "EXPIRED":
      return "bg-orange-100 text-orange-800";
    case "PENDING":
    default:
      return "bg-amber-100 text-amber-800";
  }
}

export default function DocumentGrid({
  refreshKey,
}: DocumentGridProps) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [canReviewDocuments, setCanReviewDocuments] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const reviewInFlight = useRef(false);

  const [reviewFeedback, setReviewFeedback] = useState<{
    message: string;
    warning: boolean;
    retry?: {
      id: string;
      decision: "VERIFIED" | "REJECTED";
    };
  } | null>(null);

  const loadDocuments = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/documents", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const data = await response.json() as DocumentsResponse;

      if (!response.ok || !Array.isArray(data.documents)) {
        throw new Error(
          data.error || "Unable to load your organisation's documents.",
        );
      }

      setDocuments(data.documents);
      setCanReviewDocuments(data.canReviewDocuments === true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to load documents. Please try again.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments, refreshKey]);

  async function reviewDocument(
    id: string,
    decision: "VERIFIED" | "REJECTED"
  ) {
    if (reviewInFlight.current || !canReviewDocuments) return;

    reviewInFlight.current = true;
    setReviewingId(id);
    setReviewFeedback(null);

    try {
      const response = await fetch(
        `/api/documents/${encodeURIComponent(id)}/decision`,
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision }),
        }
      );

      const data = await response.json();

      if (!response.ok || data.success !== true) {
        setReviewFeedback({
          warning: true,
          message: data.error || "Document review could not be confirmed.",
          ...(data.decisionRecorded === true || response.status >= 500
            ? { retry: { id, decision } }
            : {}),
        });
      } else {
        setReviewFeedback({
          warning: false,
          message:
            `Document ${decision.toLowerCase()}. ` +
            "Linked compliance assessments recalculated.",
        });
      }
    } catch {
      setReviewFeedback({
        warning: true,
        message:
          "Review result could not be confirmed. Refreshing the vault. " +
          "The same decision can safely be retried.",
        retry: { id, decision },
      });
    } finally {
      await loadDocuments();
      reviewInFlight.current = false;
      setReviewingId(null);
    }
  }

  return (
    <section className="op-panel op-register">
      <div className="op-panel-heading op-split-heading">
        <div>
          <h2 className="op-panel-title">
            Your documents
          </h2>
          <p className="op-description">
            Documents stored in your organisation&apos;s private vault.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDocuments()}
          disabled={isLoading}
          className="op-button op-secondary"
        >
          <RefreshCw size={16} aria-hidden="true" />
          {isLoading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {reviewFeedback && (
        <div
          role="status"
          className={`mb-5 rounded-xl border p-4 text-sm ${
            reviewFeedback.warning
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-green-200 bg-green-50 text-green-900"
          }`}
        >
          <p>{reviewFeedback.message}</p>
          {reviewFeedback.retry && (
            <button
              type="button"
              disabled={isLoading || reviewingId !== null || !canReviewDocuments}
              onClick={() => {
                const retry = reviewFeedback.retry;
                if (retry) void reviewDocument(retry.id, retry.decision);
              }}
              className="mt-3 font-semibold underline disabled:opacity-50"
            >
              Retry recorded decision or recalculation
            </button>
          )}
        </div>
      )}

      {isLoading && (
        <div
          className="op-state"
          role="status"
          aria-live="polite"
        >
          Loading your documents…
        </div>
      )}

      {!isLoading && errorMessage && (
        <div
          className="op-notice op-notice-error"
          role="alert"
        >
          <p className="font-semibold">Documents could not be loaded.</p>
          <p className="mt-1">{errorMessage}</p>

          <button
            type="button"
            onClick={() => void loadDocuments()}
            className="mt-3 font-semibold underline underline-offset-2"
          >
            Try again
          </button>
        </div>
      )}

      {!isLoading && !errorMessage && documents.length === 0 && (
        <div className="op-state op-empty">
          <FileText className="op-empty-icon" aria-hidden="true" />
          <p className="op-state-title">
            No documents uploaded yet
          </p>
          <p className="op-description">
            Your organisation&apos;s uploaded compliance documents will appear
            here.
          </p>
        </div>
      )}

      {!isLoading && !errorMessage && documents.length > 0 && (
        <div className="op-record-list">
          {documents.map((document) => (
            <article
              key={document.id}
              className="op-record"
            >
              <div className="op-record-heading">
                <div className="min-w-0">
                  <h3 className="op-record-name">
                    {document.fileName}
                  </h3>
                  <p className="op-description">
                    {document.documentType}
                  </p>
                </div>

                <span
                  className={`op-status ${getStatusClasses(document.status)}`}
                >
                  {document.status}
                </span>
              </div>

              <dl className="op-record-details">
                <div>
                  <dt className="op-description">File size</dt>
                  <dd className="op-detail-value">
                    {formatFileSize(document.fileSize)}
                  </dd>
                </div>

                <div>
                  <dt className="op-description">Uploaded</dt>
                  <dd className="op-detail-value">
                    {formatDate(document.uploadedAt)}
                  </dd>
                </div>

                <div>
                  <dt className="op-description">Verification</dt>
                  <dd className="op-detail-value">
                    {document.verified ? "Verified" : "Not verified"}
                  </dd>
                </div>

                {document.expiresAt && (
                  <div>
                    <dt className="op-description">Expires</dt>
                    <dd className="op-detail-value">
                      {formatDate(document.expiresAt)}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="op-record-actions">
                <a
                  href={`/api/documents/${encodeURIComponent(document.id)}/download`}
                  className="op-button op-secondary"
                >
                  <Download size={16} aria-hidden="true" />
                  Download document
                </a>

                {canReviewDocuments && document.status === "PENDING" && (
                  <div className="mt-4 space-y-3">
                    <p className="op-description">
                      Inspect the downloaded document before deciding.
                      Document verification alone does not establish
                      requirement compliance.
                    </p>

                    <div className="op-button-row">
                      <button
                        type="button"
                        disabled={reviewingId !== null}
                        onClick={() => {
                          if (window.confirm(
                            "Have you inspected this document and confirmed its validity?"
                          )) {
                            void reviewDocument(document.id, "VERIFIED");
                          }
                        }}
                        className="op-button op-primary"
                      >
                        Verify document
                      </button>

                      <button
                        type="button"
                        disabled={reviewingId !== null}
                        onClick={() => {
                          if (window.confirm(
                            "Reject this document for compliance use?"
                          )) {
                            void reviewDocument(document.id, "REJECTED");
                          }
                        }}
                        className="op-button op-danger"
                      >
                        Reject document
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {!isLoading && !errorMessage && documents.length > 0 && (
        <p className="op-boundary">
          {documents.length} {documents.length === 1 ? "document" : "documents"}{" "}
          in your vault. Uploading a document does not mean it has been verified.
        </p>
      )}
    </section>
  );
}

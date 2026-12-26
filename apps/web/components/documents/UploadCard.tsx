
"use client";

import React, { useRef, useState } from "react";
import { Upload, FileText } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";

const MAX_FILE_SIZE = 25 * 1024 * 1024;

const DOCUMENT_TYPES = [
  "Company Registration Certificate",
  "Tax Clearance Certificate",
  "VAT Registration",
  "B-BBEE Certificate",
  "Memorandum of Incorporation (MOI)",
  "Shareholder Register",
  "Directors Register",
  "POPIA Policy",
] as const;

const ALLOWED_CONTENT_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

type DocumentType = (typeof DOCUMENT_TYPES)[number];

type UploadUrlResponse = {
  uploadUrl?: string;
  pathname?: string;
  intentToken?: string;
  error?: string;
};

type FinalizeResponse = {
  document?: {
    id: string;
    documentType: string;
    fileName: string;
    fileSize: number | null;
    mimeType: string | null;
    status: string;
    uploadedAt: string;
  };
  error?: string;
};

type UploadStage =
  | "idle"
  | "uploading"
  | "finalizing"
  | "success"
  | "error";

type UploadCardProps = {
  onUploadComplete?: () => void;
};

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function readJson<T>(response: Response): Promise<T> {
  return response.json() as Promise<T>;
}

function uploadFileToBlob(
  uploadUrl: string,
  file: File,
  onProgress: (percentage: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.open("PUT", uploadUrl);
    xhr.setRequestHeader("Content-Type", file.type);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
        return;
      }

      reject(
        new Error(
          `Storage rejected the upload (HTTP ${xhr.status}). Please try again.`,
        ),
      );
    };

    xhr.onerror = () => {
      reject(
        new Error(
          "A network error interrupted the upload. Please try again.",
        ),
      );
    };

    xhr.onabort = () => {
      reject(new Error("The upload was interrupted."));
    };

    xhr.send(file);
  });
}

export default function UploadCard({
  onUploadComplete,
}: UploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [documentType, setDocumentType] =
    useState<DocumentType>(DOCUMENT_TYPES[0]);
  const [stage, setStage] = useState<UploadStage>("idle");
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [uploadedDocument, setUploadedDocument] =
    useState<FinalizeResponse["document"]>(undefined);

  const isBusy = stage === "uploading" || stage === "finalizing";

  function chooseFile() {
    if (!isBusy) {
      inputRef.current?.click();
    }
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.target.files?.[0];

    if (!selectedFile) return;

    setErrorMessage("");
    setUploadedDocument(undefined);
    setProgress(0);

    if (selectedFile.size < 1 || selectedFile.size > MAX_FILE_SIZE) {
      setFile(null);
      setStage("error");
      setErrorMessage("Choose a file between 1 byte and 25 MB.");
      event.target.value = "";
      return;
    }

    if (
      !ALLOWED_CONTENT_TYPES.includes(
        selectedFile.type as (typeof ALLOWED_CONTENT_TYPES)[number],
      )
    ) {
      setFile(null);
      setStage("error");
      setErrorMessage(
        "Unsupported file type. Choose a PDF, PNG, JPEG or DOCX file.",
      );
      event.target.value = "";
      return;
    }

    setFile(selectedFile);
    setStage("idle");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file || isBusy) return;

    setErrorMessage("");
    setUploadedDocument(undefined);
    setProgress(0);

    try {
      setStage("uploading");

      // Step 1: Request a short-lived, organisation-scoped upload URL.
      const urlResponse = await fetch("/api/documents/upload-url", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type,
          fileSize: file.size,
          documentType,
        }),
      });

      const urlData = await readJson<UploadUrlResponse>(urlResponse);

      if (
        !urlResponse.ok ||
        !urlData.uploadUrl ||
        !urlData.pathname ||
        !urlData.intentToken
      ) {
        throw new Error(
          urlData.error || "Unable to prepare the document upload.",
        );
      }

      // Step 2: Upload the file directly to private Blob storage.
      await uploadFileToBlob(urlData.uploadUrl, file, setProgress);

      // Step 3: Ask the server to verify the stored object and create
      // its pending-verification database record.
      setStage("finalizing");

      const finalizeResponse = await fetch("/api/documents/finalize", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          pathname: urlData.pathname,
          intentToken: urlData.intentToken,
        }),
      });

      const finalizeData =
        await readJson<FinalizeResponse>(finalizeResponse);

      if (!finalizeResponse.ok || !finalizeData.document) {
        throw new Error(
          finalizeData.error ||
            "The file was uploaded, but its document record could not be finalized. Please contact support before retrying.",
        );
      }

      setUploadedDocument(finalizeData.document);
      setStage("success");
      setProgress(100);
      setFile(null);

      if (inputRef.current) {
        inputRef.current.value = "";
      }

      // Notify the document list only after successful finalization.
      onUploadComplete?.();
    } catch (error) {
      setStage("error");
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The upload failed. Please try again.",
      );
    }
  }

  function resetUpload() {
    if (isBusy) return;

    setFile(null);
    setProgress(0);
    setErrorMessage("");
    setUploadedDocument(undefined);
    setStage("idle");

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  return (
    <section className="op-panel op-upload">
      <div className="op-panel-heading">
        <h2 className="op-panel-title">
          Upload document
        </h2>
        <p className="op-description">
          Upload a document to your organisation&apos;s private document
          vault. Uploaded documents remain pending until separately verified.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="op-form">
        <div>
          <label
            htmlFor="documentType"
            className="op-label"
          >
            Document type
          </label>

          <select
            id="documentType"
            value={documentType}
            onChange={(event) =>
              setDocumentType(event.target.value as DocumentType)
            }
            disabled={isBusy}
            className="op-input"
          >
            {DOCUMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div
          onClick={chooseFile}
          onKeyDown={(event) => {
            if (
              !isBusy &&
              (event.key === "Enter" || event.key === " ")
            ) {
              event.preventDefault();
              chooseFile();
            }
          }}
          role="button"
          tabIndex={isBusy ? -1 : 0}
          aria-label="Choose a compliance document"
          aria-disabled={isBusy}
          className="op-upload-target"
        >
          <div className="op-upload-icon" aria-hidden="true">
            {file ? <FileText aria-hidden="true" /> : <Upload aria-hidden="true" />}
          </div>

          <p className="op-upload-title">
            {file ? "Document selected" : "Click to choose a document"}
          </p>

          <p className="op-description">
            PDF, PNG, JPEG or DOCX · Maximum 25 MB
          </p>

          {file && (
            <div className="op-file-selected">
              <p className="op-file-name">
                {file.name}
              </p>
              <p className="op-description">
                {formatFileSize(file.size)}
              </p>
            </div>
          )}

          <input
            ref={inputRef}
            id="documentFile"
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hidden
            disabled={isBusy}
            onChange={handleChange}
          />
        </div>

        {(stage === "uploading" || stage === "finalizing") && (
          <div
            className="op-upload-progress"
            aria-live="polite"
            aria-atomic="true"
          >
            <div className="op-progress-label">
              <span className="op-description">
                {stage === "uploading"
                  ? "Uploading to private storage…"
                  : "Verifying upload and saving document record…"}
              </span>
              <span className="op-progress-value">
                {stage === "uploading" ? `${progress}%` : "Please wait"}
              </span>
            </div>

            <div
              className="op-progress-track"
              role="progressbar"
              aria-label="Document upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={stage === "uploading" ? progress : 100}
            >
              <div
                className={`op-progress-fill ${
                  stage === "finalizing" ? "animate-pulse" : ""
                }`}
                style={{
                  width: `${stage === "uploading" ? progress : 100}%`,
                }}
              />
            </div>
          </div>
        )}

        {stage === "error" && errorMessage && (
          <div
            role="alert"
            className="op-notice op-notice-error"
          >
            <p className="font-semibold">Upload needs attention</p>
            <p className="mt-1 break-words">{errorMessage}</p>
            <p className="mt-2 text-xs">
              If storage completed but finalization failed, the uploaded file
              may still exist in private storage. Do not assume it was saved
              to your document vault.
            </p>
          </div>
        )}

        {stage === "success" && uploadedDocument && (
          <div
            role="status"
            className="op-notice op-notice-success"
          >
            <p className="font-semibold">Document uploaded successfully.</p>
            <p className="mt-1 break-words">
              {uploadedDocument.fileName}
            </p>
            <p className="mt-1">
              Verification status:{" "}
              <span className="font-semibold">
                {uploadedDocument.status}
              </span>
            </p>
            <p className="mt-2 text-xs">
              Uploading does not constitute compliance approval or document
              verification.
            </p>
          </div>
        )}

        <div className="op-button-row">
          <button
            type="submit"
            disabled={!file || isBusy}
            className="op-button op-primary op-fill"
          >
            {stage === "uploading"
              ? "Uploading…"
              : stage === "finalizing"
                ? "Finalizing…"
                : "Upload Document"}
          </button>

          {(file || stage === "success" || stage === "error") && (
            <button
              type="button"
              onClick={resetUpload}
              disabled={isBusy}
              className="op-button op-secondary"
            >
              {stage === "success" ? "Upload another" : "Clear"}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

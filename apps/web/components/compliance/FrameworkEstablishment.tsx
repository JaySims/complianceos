"use client";

import React, {
  useEffect,
  useState,
} from "react";


type FrameworkCatalogueEntry = {
  id: string;
  name: string;
  version: string | null;
  description: string | null;
};


type FrameworkCatalogueResponse = {
  success: true;
  entries: FrameworkCatalogueEntry[];
};


type FrameworkEstablishmentProps = {
  establishedFrameworkIds: string[];
  onEstablished: () => void | Promise<void>;
};


export default function FrameworkEstablishment({
  establishedFrameworkIds,
  onEstablished,
}: FrameworkEstablishmentProps) {
  const [catalogue, setCatalogue] =
    useState<FrameworkCatalogueEntry[]>([]);

  const [catalogueLoading, setCatalogueLoading] =
    useState(true);

  const [catalogueError, setCatalogueError] =
    useState<string | null>(null);

  const [selectedFrameworkId, setSelectedFrameworkId] =
    useState<string | null>(null);

  const [establishing, setEstablishing] =
    useState(false);

  const [establishmentError, setEstablishmentError] =
    useState<string | null>(null);

  const [establishmentMessage, setEstablishmentMessage] =
    useState<string | null>(null);

  const availableFrameworks =
    catalogue.filter(
      (entry) =>
        !establishedFrameworkIds.includes(
          entry.id
        )
    );

  const selectedFramework =
    selectedFrameworkId
      ? availableFrameworks.find(
          (entry) =>
            entry.id === selectedFrameworkId
        ) ?? null
      : null;


  useEffect(() => {
    let cancelled = false;

    async function loadCatalogue() {
      setCatalogueLoading(true);
      setCatalogueError(null);

      try {
        const response =
          await fetch(
            "/api/compliance/framework-catalogue",
            {
              credentials: "include",
            }
          );

        const result =
          (await response.json()) as
            | FrameworkCatalogueResponse
            | {
                success: false;
                message?: string;
              };

        if (
          !response.ok ||
          !result.success ||
          !("entries" in result) ||
          !Array.isArray(result.entries)
        ) {
          throw new Error(
            !result.success && result.message
              ? result.message
              : "Unable to load compliance framework catalogue."
          );
        }

        if (!cancelled) {
          setCatalogue(
            result.entries
          );
        }
      } catch (error) {
        if (!cancelled) {
          setCatalogue([]);
          setCatalogueError(
            error instanceof Error
              ? error.message
              : "Unable to load compliance framework catalogue."
          );
        }
      } finally {
        if (!cancelled) {
          setCatalogueLoading(false);
        }
      }
    }

    void loadCatalogue();

    return () => {
      cancelled = true;
    };
  }, []);


  useEffect(() => {
    if (
      selectedFrameworkId &&
      (
        !catalogue.some(
          (entry) =>
            entry.id === selectedFrameworkId
        ) ||
        establishedFrameworkIds.includes(
          selectedFrameworkId
        )
      )
    ) {
      setSelectedFrameworkId(null);
    }
  }, [
    catalogue,
    establishedFrameworkIds,
    selectedFrameworkId,
  ]);


  async function establishFramework() {
    if (
      !selectedFramework ||
      establishing
    ) {
      return;
    }

    setEstablishing(true);
    setEstablishmentError(null);
    setEstablishmentMessage(null);

    try {
      const response =
        await fetch(
          "/api/compliance/frameworks",
          {
            method: "POST",

            credentials: "include",

            headers: {
              "Content-Type":
                "application/json",

              Accept:
                "application/json",
            },

            body:
              JSON.stringify({
                frameworkId:
                  selectedFramework.id,
              }),
          }
        );

      const result =
        (await response.json()) as {
          success: boolean;
          message?: string;
        };

      if (
        !response.ok ||
        !result.success
      ) {
        throw new Error(
          result.message ??
            "Compliance framework could not be established."
        );
      }

      setSelectedFrameworkId(null);

      await onEstablished();

      setEstablishmentMessage(
        `${selectedFramework.name} was established successfully.`
      );
    } catch (error) {
      setEstablishmentError(
        error instanceof Error
          ? error.message
          : "Compliance framework could not be established."
      );
    } finally {
      setEstablishing(false);
    }
  }


  return (
    <section className="op-panel">
      <div className="op-panel-heading">
        <h2 className="op-panel-title">
          Establish a compliance framework
        </h2>

        <p className="op-description">
          Add a governed compliance framework to this organisation&apos;s authoritative portfolio.
        </p>
      </div>

      {catalogueLoading ? (
        <p role="status" className="op-state-inline">
          Loading available compliance frameworks...
        </p>
      ) : catalogueError ? (
        <p role="alert" className="op-notice op-notice-error">
          {catalogueError}
        </p>
      ) : catalogue.length === 0 ? (
        <div className="op-state op-empty">
          <p className="op-state-title">
            No compliance frameworks are currently available for establishment.
          </p>

          <p className="op-description">
            ComplianceOS will show frameworks here once they have passed regulatory review and controlled provisioning.
          </p>
        </div>
      ) : availableFrameworks.length === 0 ? (
        <p className="op-state-inline">
          All currently available compliance frameworks are already established for this organisation.
        </p>
      ) : (
        <div className="space-y-6">
          <div className="op-framework-list">
            {availableFrameworks.map(
              (entry) => {
                const selected =
                  selectedFrameworkId ===
                  entry.id;

                return (
                  <button
                    key={entry.id}
                    type="button"
                    disabled={establishing}
                    onClick={() => {
                      setSelectedFrameworkId(
                        entry.id
                      );
                      setEstablishmentError(
                        null
                      );
                      setEstablishmentMessage(
                        null
                      );
                    }}
                    aria-pressed={selected}
                    className="op-selector"
                  >
                    <span className="block font-semibold">
                      {entry.name}
                    </span>

                    {entry.version && (
                      <span
                        className="op-selector-detail"
                      >
                        Version {entry.version}
                      </span>
                    )}

                    {entry.description && (
                      <span
                        className="op-selector-detail"
                      >
                        {entry.description}
                      </span>
                    )}
                  </button>
                );
              }
            )}
          </div>

          <button
            type="button"
            disabled={
              !selectedFramework ||
              establishing
            }
            onClick={() => {
              void establishFramework();
            }}
            className="op-button op-primary"
          >
            {establishing
              ? "Establishing framework..."
              : "Establish selected framework"}
          </button>
        </div>
      )}

      {establishmentError && (
        <p role="alert" className="op-notice op-notice-error mt-4">
          {establishmentError}
        </p>
      )}

      {establishmentMessage && (
        <p role="status" className="op-notice op-notice-success mt-4">
          {establishmentMessage}
        </p>
      )}
    </section>
  );
}
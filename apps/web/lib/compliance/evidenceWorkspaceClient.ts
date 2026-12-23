export type EvidenceMutationOutcome = {
  kind: "SAVED" | "REJECTED" | "REFRESH_REQUIRED";
  message: string;
};

export async function sendEvidenceMutation(
  path: string,
  body: Record<string, unknown>,
  fetcher: typeof fetch = fetch
): Promise<EvidenceMutationOutcome> {
  try {
    const response = await fetcher(path, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (response.ok && data.success === true) {
      return {
        kind: "SAVED",
        message: "Evidence change saved. Refreshing the assessment.",
      };
    }

    if (data.mutationCommitted === true) {
      return {
        kind: "REFRESH_REQUIRED",
        message:
          "Evidence change was committed, but recalculation failed. Do not resubmit. Refreshing the assessment.",
      };
    }

    if (
      data.mutationCommitted === false ||
      [400, 401, 403, 404, 409].includes(response.status)
    ) {
      return {
        kind: "REJECTED",
        message: typeof data.message === "string"
          ? data.message
          : "The evidence request was rejected.",
      };
    }
  } catch {
    // The server may have committed a mutation even if the
    // response never reached the browser.
  }

  return {
    kind: "REFRESH_REQUIRED",
    message:
      "The mutation outcome could not be confirmed. Do not resubmit. Refreshing existing records.",
  };
}

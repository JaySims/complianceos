export const MAX_JSON_BODY_BYTES = 16 * 1024;

/**
 * Reads a bounded UTF-8 JSON object.
 * The actual stream size is checked independently
 * of the declared Content-Length.
 */
export async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const declaredLength =
      request.headers.get("content-length");

    if (declaredLength !== null) {
      if (!/^[0-9]+$/.test(declaredLength)) {
        return null;
      }

      const length = Number(declaredLength);

      if (
        !Number.isSafeInteger(length) ||
        length > MAX_JSON_BODY_BYTES
      ) {
        return null;
      }
    }

    if (!request.body) {
      return null;
    }

    const reader = request.body.getReader();

    const buffer = new Uint8Array(
      MAX_JSON_BODY_BYTES,
    );

    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } =
          await reader.read();

        if (done) {
          break;
        }

        if (
          value.byteLength >
          MAX_JSON_BODY_BYTES - totalBytes
        ) {
          void reader.cancel().catch(
            () => undefined,
          );

          return null;
        }

        buffer.set(value, totalBytes);

        totalBytes += value.byteLength;
      }
    } finally {
      reader.releaseLock();
    }

    if (totalBytes === 0) {
      return null;
    }

    const text = new TextDecoder(
      "utf-8",
      { fatal: true },
    ).decode(
      buffer.subarray(0, totalBytes),
    );

    const body: unknown = JSON.parse(text);

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return null;
    }

    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

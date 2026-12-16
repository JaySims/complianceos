import { randomUUID } from "node:crypto";

type AuthenticationOperation =
  | "login"
  | "register";

/**
 * Logs only explicitly permitted authentication metadata.
 *
 * Never accepts raw errors, request bodies, credentials,
 * session tokens or database records.
 */
export function logAuthenticationFailure(
  operation: AuthenticationOperation,
): void {
  try {
    const safeOperation =
      operation === "login" || operation === "register"
        ? operation
        : "unknown";

    console.error(
      JSON.stringify({
        event: "authentication.failure",
        operation: safeOperation,
        severity: "error",
        timestamp: new Date().toISOString(),
        correlationId: randomUUID(),
      }),
    );
  } catch {
    // Logging failure must not replace the original
    // authentication error response.
  }
}

import { createHmac } from "node:crypto";

import {
  getAuthenticationRateLimitPolicy,
  type AuthenticationRateLimitOperation,
} from "@/lib/auth/authenticationRateLimitPolicy";

const KEY_NAMESPACE =
  "complianceos:authentication-rate-limit:v1";

const MAX_IDENTIFIER_BYTES = 1024;

function getRateLimitSecret(): Buffer {
  const secret = process.env.AUTH_RATE_LIMIT_SECRET;

  if (
    typeof secret !== "string" ||
    !/^[0-9a-fA-F]{64}$/.test(secret)
  ) {
    throw new Error(
      "Authentication rate-limit secret is not configured correctly.",
    );
  }

  return Buffer.from(secret, "hex");
}

export function isValidAuthenticationRateLimitIdentifier(
  email: unknown,
): email is string {
  if (
    typeof email !== "string" ||
    Buffer.byteLength(email, "utf8") > MAX_IDENTIFIER_BYTES
  ) {
    return false;
  }

  const normalizedEmail = email.trim().toLowerCase();

  return (
    normalizedEmail.length > 0 &&
    Buffer.byteLength(normalizedEmail, "utf8")
      <= MAX_IDENTIFIER_BYTES
  );
}

export function createAuthenticationRateLimitKey(
  operation: AuthenticationRateLimitOperation,
  email: string,
): string {
  getAuthenticationRateLimitPolicy(operation);

  if (!isValidAuthenticationRateLimitIdentifier(email)) {
    throw new Error(
      "Invalid authentication rate-limit identifier.",
    );
  }

  const normalizedEmail = email.trim().toLowerCase();

  const secret = getRateLimitSecret();

  const input = JSON.stringify([
    KEY_NAMESPACE,
    operation,
    normalizedEmail,
  ]);

  return createHmac("sha256", secret)
    .update(input, "utf8")
    .digest("hex");
}

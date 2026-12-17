export type AuthenticationRateLimitOperation =
  | "LOGIN"
  | "REGISTER";

export const AUTHENTICATION_RATE_LIMIT_POLICY = {
  LOGIN: {
    maxAttempts: 10,
    maxRecords: 20_000,
    advisoryLockId: 1,
    windowSeconds: 15 * 60,
  },
  REGISTER: {
    maxAttempts: 5,
    maxRecords: 5_000,
    advisoryLockId: 2,
    windowSeconds: 60 * 60,
  },
} as const;

export function getAuthenticationRateLimitPolicy(
  operation: AuthenticationRateLimitOperation,
) {
  if (operation !== "LOGIN" && operation !== "REGISTER") {
    throw new Error("Invalid authentication rate-limit operation.");
  }

  return AUTHENTICATION_RATE_LIMIT_POLICY[operation];
}


// Dedicated PostgreSQL advisory-lock namespace.
// Admission and cleanup must share this namespace.
export const AUTHENTICATION_RATE_LIMIT_LOCK_NAMESPACE =
  1129272147;

export const AUTHENTICATION_RATE_LIMIT_CLEANUP_POLICY = {
  batchSize: 500,
  maxBatches: 5,
} as const;

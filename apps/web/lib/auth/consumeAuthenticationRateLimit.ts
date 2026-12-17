import { prisma } from "@/lib/prisma";

import {
  AUTHENTICATION_RATE_LIMIT_LOCK_NAMESPACE,
  getAuthenticationRateLimitPolicy,
  type AuthenticationRateLimitOperation,
} from "@/lib/auth/authenticationRateLimitPolicy";

export type AuthenticationRateLimitDecision =
  | {
      allowed: true;
    }
  | {
      allowed: false;
      retryAfterSeconds: number;
    };

type CounterResult = {
  attemptCount: number;
};

type ExpirationResult = {
  retryAfterSeconds: number;
};

export async function consumeAuthenticationRateLimit(
  key: string,
  operation: AuthenticationRateLimitOperation,
): Promise<AuthenticationRateLimitDecision> {
  if (
    typeof key !== "string" ||
    key.length !== 64 ||
    !/^[0-9a-f]{64}$/.test(key)
  ) {
    throw new Error("Invalid authentication rate-limit key.");
  }

  const policy = getAuthenticationRateLimitPolicy(operation);

  return prisma.$transaction(async (tx) => {
    // Bound database lock waiting and statement execution.
    await tx.$executeRaw`
      SET LOCAL lock_timeout = '1500ms'
    `;

    await tx.$executeRaw`
      SET LOCAL statement_timeout = '3000ms'
    `;

    // Separate operation locks protect capacity admission.
    // PostgreSQL releases these locks when the transaction ends.
    await tx.$queryRaw`
      SELECT 1 AS "locked"
      FROM pg_advisory_xact_lock(
        ${AUTHENTICATION_RATE_LIMIT_LOCK_NAMESPACE}::integer,
        ${policy.advisoryLockId}::integer
      )
    `;

    const existing = await tx.$queryRaw<
      { operation: string }[]
    >`
      SELECT "operation"::text AS "operation"
      FROM "AuthenticationRateLimit"
      WHERE "key" = ${key}
      FOR UPDATE
    `;

    if (existing.length > 1) {
      throw new Error(
        "Invalid authentication rate-limit state.",
      );
    }

    if (
      existing.length === 1 &&
      existing[0].operation !== operation
    ) {
      throw new Error(
        "Authentication rate-limit operation mismatch.",
      );
    }

    if (existing.length === 0) {
      const capacity = await tx.$queryRaw<
        { recordCount: number }[]
      >`
        SELECT COUNT(*)::integer AS "recordCount"
        FROM "AuthenticationRateLimit"
        WHERE "operation" =
          ${operation}::"AuthenticationRateLimitOperation"
      `;

      if (
        capacity.length !== 1 ||
        !Number.isInteger(capacity[0].recordCount) ||
        capacity[0].recordCount < 0
      ) {
        throw new Error(
          "Invalid authentication rate-limit capacity.",
        );
      }

      if (capacity[0].recordCount >= policy.maxRecords) {
        throw new Error(
          "Authentication rate-limit capacity unavailable.",
        );
      }
    }

    const rows = await tx.$queryRaw<CounterResult[]>`
      INSERT INTO "AuthenticationRateLimit" (
        "key",
        "operation",
        "attemptCount",
        "windowStartedAt",
        "expiresAt",
        "createdAt",
        "updatedAt"
      )
      VALUES (
        ${key},
        ${operation}::"AuthenticationRateLimitOperation",
        1,
        statement_timestamp(),
        statement_timestamp()
          + (${policy.windowSeconds}::integer * INTERVAL '1 second'),
        statement_timestamp(),
        statement_timestamp()
      )
      ON CONFLICT ("key")
      DO UPDATE SET
        "attemptCount" = CASE
          WHEN "AuthenticationRateLimit"."expiresAt"
            <= statement_timestamp()
          THEN 1
          ELSE "AuthenticationRateLimit"."attemptCount" + 1
        END,
        "windowStartedAt" = CASE
          WHEN "AuthenticationRateLimit"."expiresAt"
            <= statement_timestamp()
          THEN statement_timestamp()
          ELSE "AuthenticationRateLimit"."windowStartedAt"
        END,
        "expiresAt" = CASE
          WHEN "AuthenticationRateLimit"."expiresAt"
            <= statement_timestamp()
          THEN statement_timestamp()
            + (${policy.windowSeconds}::integer * INTERVAL '1 second')
          ELSE "AuthenticationRateLimit"."expiresAt"
        END,
        "updatedAt" = statement_timestamp()
      WHERE
        "AuthenticationRateLimit"."operation"
          = ${operation}::"AuthenticationRateLimitOperation"
        AND (
          "AuthenticationRateLimit"."expiresAt"
            <= statement_timestamp()
          OR "AuthenticationRateLimit"."attemptCount"
            < ${policy.maxAttempts}::integer
        )
      RETURNING "attemptCount"
    `;

    if (rows.length === 1) {
      const count = rows[0].attemptCount;

      if (
        !Number.isInteger(count) ||
        count < 1 ||
        count > policy.maxAttempts
      ) {
        throw new Error("Invalid authentication rate-limit result.");
      }

      return {
        allowed: true,
      };
    }

    if (rows.length !== 0) {
      throw new Error("Unexpected authentication rate-limit result.");
    }

    const expiration = await tx.$queryRaw<ExpirationResult[]>`
      SELECT
        GREATEST(
          1,
          CEIL(
            EXTRACT(
              EPOCH FROM (
                "expiresAt" - statement_timestamp()
              )
            )
          )
        )::integer AS "retryAfterSeconds"
      FROM "AuthenticationRateLimit"
      WHERE
        "key" = ${key}
        AND "operation"
          = ${operation}::"AuthenticationRateLimitOperation"
    `;

    if (expiration.length !== 1) {
      throw new Error("Authentication rate-limit state unavailable.");
    }

    const retryAfterSeconds = expiration[0].retryAfterSeconds;

    if (
      !Number.isInteger(retryAfterSeconds) ||
      retryAfterSeconds < 1 ||
      retryAfterSeconds > policy.windowSeconds
    ) {
      throw new Error("Invalid authentication rate-limit expiration.");
    }

    return {
      allowed: false,
      retryAfterSeconds,
    };
  }, {
    isolationLevel: "ReadCommitted",
    maxWait: 2000,
    timeout: 10000,
  });
}

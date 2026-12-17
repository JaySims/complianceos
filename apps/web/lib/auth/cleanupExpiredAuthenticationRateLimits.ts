import { prisma } from "@/lib/prisma";

import {
  AUTHENTICATION_RATE_LIMIT_CLEANUP_POLICY,
  AUTHENTICATION_RATE_LIMIT_LOCK_NAMESPACE,
  getAuthenticationRateLimitPolicy,
  type AuthenticationRateLimitOperation,
} from "@/lib/auth/authenticationRateLimitPolicy";

export type AuthenticationRateLimitCleanupResult = {
  deleted: number;
  batches: number;
};

async function cleanupBatch(
  operation: AuthenticationRateLimitOperation,
): Promise<number> {
  const policy =
    getAuthenticationRateLimitPolicy(operation);

  const { batchSize } =
    AUTHENTICATION_RATE_LIMIT_CLEANUP_POLICY;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SET LOCAL lock_timeout = '1500ms'
    `;

    await tx.$executeRaw`
      SET LOCAL statement_timeout = '3000ms'
    `;

    // Share the admission lock to prevent deletion
    // racing with renewal of the same operation.
    await tx.$queryRaw`
      SELECT 1 AS "locked"
      FROM pg_advisory_xact_lock(
        ${AUTHENTICATION_RATE_LIMIT_LOCK_NAMESPACE}::integer,
        ${policy.advisoryLockId}::integer
      )
    `;

    const deleted = await tx.$executeRaw`
      WITH candidates AS (
        SELECT "key"
        FROM "AuthenticationRateLimit"
        WHERE "operation" =
          ${operation}::"AuthenticationRateLimitOperation"
          AND "expiresAt" <= statement_timestamp()
        ORDER BY "expiresAt", "key"
        LIMIT ${batchSize}::integer
      )
      DELETE FROM "AuthenticationRateLimit" AS counter
      USING candidates
      WHERE counter."key" = candidates."key"
        AND counter."operation" =
          ${operation}::"AuthenticationRateLimitOperation"
        AND counter."expiresAt" <= statement_timestamp()
    `;

    if (
      !Number.isInteger(deleted) ||
      deleted < 0 ||
      deleted > batchSize
    ) {
      throw new Error(
        "Invalid authentication cleanup result.",
      );
    }

    return deleted;
  }, {
    isolationLevel: "ReadCommitted",
    maxWait: 2000,
    timeout: 10000,
  });
}

export async function cleanupExpiredAuthenticationRateLimits():
  Promise<AuthenticationRateLimitCleanupResult> {
  const { batchSize, maxBatches } =
    AUTHENTICATION_RATE_LIMIT_CLEANUP_POLICY;

  const operations = ["LOGIN", "REGISTER"] as const;

  const exhausted =
    new Set<AuthenticationRateLimitOperation>();

  let deleted = 0;
  let batches = 0;
  let failed = false;

  // Alternate operations within a shared batch budget.
  // Each operation receives an opportunity to reclaim
  // expired records during a scheduled execution.
  while (
    batches < maxBatches &&
    exhausted.size < operations.length
  ) {
    for (const operation of operations) {
      if (batches >= maxBatches) break;
      if (exhausted.has(operation)) continue;

      batches++;

      try {
        const count = await cleanupBatch(operation);

        deleted += count;

        if (count < batchSize) {
          exhausted.add(operation);
        }
      } catch {
        failed = true;
        exhausted.add(operation);
      }
    }
  }

  if (failed) {
    throw new Error(
      "Authentication rate-limit cleanup failed.",
    );
  }

  return { deleted, batches };
}

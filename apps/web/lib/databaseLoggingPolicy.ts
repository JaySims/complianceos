import type { Prisma } from "@prisma/client";

/**
 * Raw database diagnostics are restricted to explicit
 * local development environments.
 *
 * Preview and production deployments must use
 * controlled application-level error reporting.
 */
export function getDatabaseLogLevels(): Prisma.LogLevel[] {
  if (process.env.VERCEL_ENV) {
    return [];
  }

  if (process.env.VERCEL === "1") {
    return [];
  }

  if (process.env.NODE_ENV === "development") {
    return ["error", "warn"];
  }

  return [];
}

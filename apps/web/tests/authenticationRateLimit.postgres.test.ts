import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

import type {
  AuthenticationRateLimitOperation,
} from "@/lib/auth/authenticationRateLimitPolicy";

const enabled =
  process.env.COMPLIANCEOS_LOCAL_AUTH_DB_TEST === "1";

type CounterService =
  typeof import("@/lib/auth/consumeAuthenticationRateLimit");

describe.skipIf(enabled === false)(
  "Authentication rate limiting — real PostgreSQL",
  () => {
    let prisma: PrismaClient;
    let consume: CounterService["consumeAuthenticationRateLimit"];

    let cleanup: typeof import(
      "@/lib/auth/cleanupExpiredAuthenticationRateLimits"
    )["cleanupExpiredAuthenticationRateLimits"];

    function key(value: string): string {
      return createHash("sha256")
        .update(`complianceos-local-test:${value}`)
        .digest("hex");
    }

    async function countCounters(
      operation: AuthenticationRateLimitOperation,
    ): Promise<number> {
      const result = await prisma.$queryRaw<
        { count: number }[]
      >`
        SELECT COUNT(*)::integer AS "count"
        FROM "AuthenticationRateLimit"
        WHERE "operation" =
          ${operation}::"AuthenticationRateLimitOperation"
      `;

      return result[0].count;
    }

    async function seedCounters(
      operation: AuthenticationRateLimitOperation,
      count: number,
    ) {
      await prisma.$executeRaw`
        INSERT INTO "AuthenticationRateLimit" (
          "key",
          "operation",
          "attemptCount",
          "windowStartedAt",
          "expiresAt",
          "createdAt",
          "updatedAt"
        )
        SELECT
          md5(${operation} || ':a:' || n::text)
            || md5(${operation} || ':b:' || n::text),
          ${operation}::"AuthenticationRateLimitOperation",
          1,
          statement_timestamp(),
          statement_timestamp() + INTERVAL '10 minutes',
          statement_timestamp(),
          statement_timestamp()
        FROM generate_series(1, ${count}::integer) AS n
      `;
    }

    beforeAll(async () => {
      const databaseUrl = process.env.DATABASE_URL;

      if (!databaseUrl) {
        throw new Error("Missing isolated database URL.");
      }

      const parsed = new URL(databaseUrl);

      if (
        parsed.protocol !== "postgresql:" ||
        parsed.hostname !== "127.0.0.1" ||
        parsed.port !== "55432" ||
        parsed.pathname !== "/complianceos_auth_test" ||
        parsed.username !== "complianceos_test" ||
        process.env.DIRECT_URL !== databaseUrl ||
        parsed.searchParams.get("schema") !== "public"
      ) {
        throw new Error("Unsafe database test configuration.");
      }

      const database = await import("@/lib/prisma");
      prisma = database.prisma;

      const identity = await prisma.$queryRaw<
        { database: string; username: string }[]
      >`
        SELECT
          current_database() AS "database",
          current_user AS "username"
      `;

      if (
        identity.length !== 1 ||
        identity[0].database !== "complianceos_auth_test" ||
        identity[0].username !== "complianceos_test"
      ) {
        throw new Error("Unexpected database identity.");
      }

      const service = await import(
        "@/lib/auth/consumeAuthenticationRateLimit"
      );

      consume = service.consumeAuthenticationRateLimit;

      const cleanupService = await import(
        "@/lib/auth/cleanupExpiredAuthenticationRateLimits"
      );

      cleanup =
        cleanupService.cleanupExpiredAuthenticationRateLimits;
    });

    beforeEach(async () => {
      await prisma.$executeRaw`
        DELETE FROM "AuthenticationRateLimit"
      `;
    });

    afterAll(async () => {
      if (prisma) {
        await prisma.$disconnect();
      }
    });

    const operations = [
      {
        operation: "LOGIN",
        attempts: 10,
        windowSeconds: 900,
        capacity: 20_000,
        concurrentRequests: 15,
      },
      {
        operation: "REGISTER",
        attempts: 5,
        windowSeconds: 3600,
        capacity: 5_000,
        concurrentRequests: 10,
      },
    ] as const;

    for (const policy of operations) {
      it(`enforces ${policy.operation} attempt limits`, async () => {
        const identifier = key(`${policy.operation}-limit`);

        for (let attempt = 0; attempt < policy.attempts; attempt++) {
          expect(await consume(identifier, policy.operation))
            .toEqual({ allowed: true });
        }

        const denied = await consume(
          identifier,
          policy.operation,
        );

        expect(denied.allowed).toBe(false);

        if (denied.allowed === false) {
          expect(denied.retryAfterSeconds)
            .toBeGreaterThan(0);

          expect(denied.retryAfterSeconds)
            .toBeLessThanOrEqual(policy.windowSeconds);
        }

        expect(await countCounters(policy.operation))
          .toBe(1);
      });

      it(`preserves ${policy.operation} limits under concurrency`, async () => {
        const identifier = key(
          `${policy.operation}-concurrent`,
        );

        const results = await Promise.all(
          Array.from(
            { length: policy.concurrentRequests },
            () => consume(identifier, policy.operation),
          ),
        );

        expect(
          results.filter((result) => result.allowed),
        ).toHaveLength(policy.attempts);

        expect(
          results.filter(
            (result) => result.allowed === false,
          ),
        ).toHaveLength(
          policy.concurrentRequests - policy.attempts,
        );

        expect(await countCounters(policy.operation))
          .toBe(1);
      }, 15000);

      it(`admits only one claimant for the final ${policy.operation} slot`, async () => {
        await seedCounters(
          policy.operation,
          policy.capacity - 1,
        );

        const results = await Promise.allSettled([
          consume(
            key(`${policy.operation}-final-a`),
            policy.operation,
          ),
          consume(
            key(`${policy.operation}-final-b`),
            policy.operation,
          ),
        ]);

        expect(
          results.filter(
            (result) =>
              result.status === "fulfilled" &&
              result.value.allowed,
          ),
        ).toHaveLength(1);

        const rejected = results.filter(
          (result) => result.status === "rejected",
        );

        expect(rejected).toHaveLength(1);

        expect(rejected[0]).toMatchObject({
          reason: {
            message:
              "Authentication rate-limit capacity unavailable.",
          },
        });

        expect(await countCounters(policy.operation))
          .toBe(policy.capacity);
      }, 15000);

      it(`preserves existing ${policy.operation} counters at capacity`, async () => {
        const identifier = key(
          `${policy.operation}-existing`,
        );

        await consume(identifier, policy.operation);

        await seedCounters(
          policy.operation,
          policy.capacity - 1,
        );

        expect(await consume(identifier, policy.operation))
          .toEqual({ allowed: true });

        expect(await countCounters(policy.operation))
          .toBe(policy.capacity);
      }, 15000);

      it(`isolates capacity exhaustion for ${policy.operation}`, async () => {
        const otherOperation =
          policy.operation === "LOGIN"
            ? "REGISTER"
            : "LOGIN";

        await seedCounters(
          policy.operation,
          policy.capacity,
        );

        await expect(
          consume(
            key(`${policy.operation}-full`),
            policy.operation,
          ),
        ).rejects.toThrow(
          "Authentication rate-limit capacity unavailable.",
        );

        expect(
          await consume(
            key(`${otherOperation}-available`),
            otherOperation,
          ),
        ).toEqual({ allowed: true });

        expect(await countCounters(otherOperation))
          .toBe(1);

        expect(await countCounters(policy.operation))
          .toBe(policy.capacity);
      }, 15000);
    }

    it("renews an expired counter", async () => {
      const identifier = key("expired");

      await consume(identifier, "LOGIN");

      await prisma.$executeRaw`
        UPDATE "AuthenticationRateLimit"
        SET
          "attemptCount" = 10,
          "windowStartedAt" =
            statement_timestamp() - INTERVAL '20 minutes',
          "expiresAt" =
            statement_timestamp() - INTERVAL '5 minutes'
        WHERE "key" = ${identifier}
      `;

      expect(await consume(identifier, "LOGIN"))
        .toEqual({ allowed: true });

      const row =
        await prisma.authenticationRateLimit.findUniqueOrThrow({
          where: { key: identifier },
        });

      expect(row.attemptCount).toBe(1);

      expect(row.expiresAt.getTime())
        .toBeGreaterThan(Date.now());
    });

    it("rejects invalid counter identifiers", async () => {
      await expect(
        consume("invalid-key", "LOGIN"),
      ).rejects.toThrow(
        "Invalid authentication rate-limit key.",
      );

      expect(await countCounters("LOGIN")).toBe(0);
      expect(await countCounters("REGISTER")).toBe(0);
    });

    it("rejects an operation mismatch without changing the counter", async () => {
      const identifier = key("operation-mismatch");

      await consume(identifier, "LOGIN");

      await expect(
        consume(identifier, "REGISTER"),
      ).rejects.toThrow(
        "Authentication rate-limit operation mismatch.",
      );

      const row =
        await prisma.authenticationRateLimit.findUniqueOrThrow({
          where: { key: identifier },
        });

      expect(row.operation).toBe("LOGIN");
      expect(row.attemptCount).toBe(1);
      expect(await countCounters("REGISTER")).toBe(0);
    });

    async function expireCounters(
      operation: AuthenticationRateLimitOperation,
    ) {
      await prisma.$executeRaw`
        UPDATE "AuthenticationRateLimit"
        SET
          "windowStartedAt" =
            statement_timestamp() - INTERVAL '2 hours',
          "expiresAt" =
            statement_timestamp() - INTERVAL '1 hour'
        WHERE "operation" =
          ${operation}::"AuthenticationRateLimitOperation"
      `;
    }

    it("returns zero deletions for an empty table", async () => {
      expect(await cleanup()).toEqual({
        deleted: 0,
        batches: 2,
      });
    });

    it("removes expired counters and preserves active counters", async () => {
      await seedCounters("LOGIN", 20);
      await seedCounters("REGISTER", 20);

      await expireCounters("LOGIN");
      await expireCounters("REGISTER");

      const activeLogin = key("cleanup-active-login");
      const activeRegister = key("cleanup-active-register");

      await consume(activeLogin, "LOGIN");
      await consume(activeRegister, "REGISTER");

      const result = await cleanup();

      expect(result.deleted).toBe(40);
      expect(await countCounters("LOGIN")).toBe(1);
      expect(await countCounters("REGISTER")).toBe(1);

      expect(
        await prisma.authenticationRateLimit.findUnique({
          where: { key: activeLogin },
        }),
      ).not.toBeNull();

      expect(
        await prisma.authenticationRateLimit.findUnique({
          where: { key: activeRegister },
        }),
      ).not.toBeNull();
    });

    it("enforces the shared five-batch deletion budget", async () => {
      await seedCounters("LOGIN", 3000);
      await seedCounters("REGISTER", 3000);

      await expireCounters("LOGIN");
      await expireCounters("REGISTER");

      const result = await cleanup();

      expect(result).toEqual({
        deleted: 2500,
        batches: 5,
      });

      expect(await countCounters("LOGIN")).toBe(1500);
      expect(await countCounters("REGISTER")).toBe(2000);
    }, 15000);

    it("reclaims expired capacity for new identifiers", async () => {
      await seedCounters("REGISTER", 5000);
      await expireCounters("REGISTER");

      const identifier = key("reclaimed-registration");

      await expect(
        consume(identifier, "REGISTER"),
      ).rejects.toThrow(
        "Authentication rate-limit capacity unavailable.",
      );

      const result = await cleanup();

      expect(result.deleted).toBeGreaterThan(0);
      expect(result.deleted).toBeLessThanOrEqual(2500);

      expect(await consume(identifier, "REGISTER"))
        .toEqual({ allowed: true });

      expect(await countCounters("REGISTER"))
        .toBeLessThan(5000);
    }, 15000);

    it("preserves renewed counters during concurrent cleanup", async () => {
      const identifier = key("cleanup-concurrent-renewal");

      for (let attempt = 0; attempt < 5; attempt++) {
        await consume(identifier, "LOGIN");
        await expireCounters("LOGIN");

        const [decision] = await Promise.all([
          consume(identifier, "LOGIN"),
          cleanup(),
        ]);

        expect(decision).toEqual({ allowed: true });

        const row =
          await prisma.authenticationRateLimit.findUniqueOrThrow({
            where: { key: identifier },
          });

        expect(row.attemptCount).toBe(1);
        expect(row.expiresAt.getTime())
          .toBeGreaterThan(Date.now());
      }
    }, 15000);

    it("safely handles overlapping cleanup executions", async () => {
      await seedCounters("LOGIN", 600);
      await seedCounters("REGISTER", 600);

      await expireCounters("LOGIN");
      await expireCounters("REGISTER");

      const results = await Promise.all([
        cleanup(),
        cleanup(),
      ]);

      expect(
        results.reduce(
          (total, result) => total + result.deleted,
          0,
        ),
      ).toBe(1200);

      expect(await countCounters("LOGIN")).toBe(0);
      expect(await countCounters("REGISTER")).toBe(0);

      for (const result of results) {
        expect(result.batches).toBeLessThanOrEqual(5);
      }
    }, 15000);
  },
);

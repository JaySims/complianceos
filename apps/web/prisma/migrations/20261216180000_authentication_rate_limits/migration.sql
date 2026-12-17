-- Authentication rate-limiting foundation.
-- Additive migration. Existing application records are unchanged.

CREATE TYPE "AuthenticationRateLimitOperation"
AS ENUM ('LOGIN', 'REGISTER');

CREATE TABLE "AuthenticationRateLimit" (
    "key" VARCHAR(64) NOT NULL,
    "operation" "AuthenticationRateLimitOperation" NOT NULL,
    "attemptCount" INTEGER NOT NULL DEFAULT 1,
    "windowStartedAt" TIMESTAMPTZ(3) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AuthenticationRateLimit_pkey"
        PRIMARY KEY ("key"),

    CONSTRAINT "AuthenticationRateLimit_key_format_check"
        CHECK ("key" ~ '^[0-9a-f]{64}$'),

    CONSTRAINT "AuthenticationRateLimit_attempt_count_check"
        CHECK ("attemptCount" BETWEEN 1 AND 1000),

    CONSTRAINT "AuthenticationRateLimit_window_check"
        CHECK ("expiresAt" > "windowStartedAt")
);

CREATE INDEX "AuthenticationRateLimit_expiresAt_idx"
ON "AuthenticationRateLimit" ("expiresAt");


CREATE INDEX "AuthenticationRateLimit_operation_expiresAt_key_idx"
ON "AuthenticationRateLimit" (
    "operation", "expiresAt", "key"
);

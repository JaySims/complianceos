import { createHmac } from "node:crypto";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  createAuthenticationRateLimitKey,
} from "@/lib/auth/createAuthenticationRateLimitKey";

import type {
  AuthenticationRateLimitOperation,
} from "@/lib/auth/authenticationRateLimitPolicy";

// Synthetic test fixtures only.
// Never use these values in a deployed environment.
const TEST_SECRET = "ab".repeat(32);
const SECOND_TEST_SECRET = "cd".repeat(32);
const EMAIL = "user@example.test";

beforeEach(() => {
  vi.stubEnv(
    "AUTH_RATE_LIMIT_SECRET",
    TEST_SECRET,
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Authentication rate-limit identifiers", () => {
  it("returns a 64-character lowercase hexadecimal digest", () => {
    const key = createAuthenticationRateLimitKey(
      "LOGIN",
      EMAIL,
    );

    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it("produces deterministic identifiers", () => {
    expect(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).toBe(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    );
  });

  it("normalizes email case", () => {
    expect(
      createAuthenticationRateLimitKey(
        "LOGIN",
        "USER@EXAMPLE.TEST",
      ),
    ).toBe(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    );
  });

  it("normalizes surrounding whitespace", () => {
    expect(
      createAuthenticationRateLimitKey(
        "LOGIN",
        "  user@example.test  ",
      ),
    ).toBe(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    );
  });

  it("separates login and registration identifiers", () => {
    expect(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).not.toBe(
      createAuthenticationRateLimitKey("REGISTER", EMAIL),
    );
  });

  it("separates different email identifiers", () => {
    expect(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).not.toBe(
      createAuthenticationRateLimitKey(
        "LOGIN",
        "another@example.test",
      ),
    );
  });

  it("separates independently configured secrets", () => {
    const first = createAuthenticationRateLimitKey(
      "LOGIN",
      EMAIL,
    );

    vi.stubEnv(
      "AUTH_RATE_LIMIT_SECRET",
      SECOND_TEST_SECRET,
    );

    expect(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).not.toBe(first);
  });

  it("matches the expected namespaced HMAC", () => {
    const expected = createHmac(
      "sha256",
      Buffer.from(TEST_SECRET, "hex"),
    )
      .update(
        JSON.stringify([
          "complianceos:authentication-rate-limit:v1",
          "LOGIN",
          EMAIL,
        ]),
        "utf8",
      )
      .digest("hex");

    expect(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).toBe(expected);
  });

  it("does not include the plaintext email", () => {
    expect(
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).not.toContain(EMAIL);
  });

  it("rejects a missing dedicated secret", () => {
    vi.stubEnv("AUTH_RATE_LIMIT_SECRET", undefined);

    expect(() =>
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).toThrow(
      "Authentication rate-limit secret is not configured correctly.",
    );
  });

  it.each([
    "",
    "short-secret",
    "ab".repeat(31),
    "ab".repeat(33),
    "zz".repeat(32),
    " " + TEST_SECRET,
  ])("rejects invalid secret format %#", (secret) => {
    vi.stubEnv("AUTH_RATE_LIMIT_SECRET", secret);

    expect(() =>
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).toThrow(
      "Authentication rate-limit secret is not configured correctly.",
    );
  });

  it("does not fall back to the JWT secret", () => {
    vi.stubEnv("AUTH_RATE_LIMIT_SECRET", undefined);
    vi.stubEnv("JWT_SECRET", TEST_SECRET);

    expect(() =>
      createAuthenticationRateLimitKey("LOGIN", EMAIL),
    ).toThrow(
      "Authentication rate-limit secret is not configured correctly.",
    );
  });

  it.each([
    "",
    "   ",
    "a".repeat(1025),
    "é".repeat(513),
  ])("rejects invalid identifier %#", (email) => {
    expect(() =>
      createAuthenticationRateLimitKey("LOGIN", email),
    ).toThrow(
      "Invalid authentication rate-limit identifier.",
    );
  });

  it("rejects non-string identifiers", () => {
    expect(() =>
      createAuthenticationRateLimitKey(
        "LOGIN",
        null as unknown as string,
      ),
    ).toThrow(
      "Invalid authentication rate-limit identifier.",
    );
  });

  it("rejects unsupported authentication operations", () => {
    expect(() =>
      createAuthenticationRateLimitKey(
        "UNKNOWN" as AuthenticationRateLimitOperation,
        EMAIL,
      ),
    ).toThrow(
      "Invalid authentication rate-limit operation.",
    );
  });
});

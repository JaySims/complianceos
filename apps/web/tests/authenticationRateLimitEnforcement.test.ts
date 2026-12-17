import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  consume: vi.fn(),
  logFailure: vi.fn(),
}));

vi.mock(
  "@/lib/auth/consumeAuthenticationRateLimit",
  () => ({
    consumeAuthenticationRateLimit: mocks.consume,
  }),
);

vi.mock("@/lib/auth/securityLogger", () => ({
  logAuthenticationFailure: mocks.logFailure,
}));

import {
  enforceAuthenticationRateLimit,
} from "@/lib/auth/enforceAuthenticationRateLimit";

import {
  createAuthenticationRateLimitKey,
} from "@/lib/auth/createAuthenticationRateLimitKey";

const EMAIL = "user@example.test";
const TEST_SECRET = "ab".repeat(32);

function expectPrivate(response: Response) {
  expect(response.headers.get("Cache-Control"))
    .toBe("private, no-store, max-age=0");

  expect(response.headers.get("Pragma"))
    .toBe("no-cache");

  expect(response.headers.get("Set-Cookie"))
    .toBeNull();
}

beforeEach(() => {
  vi.resetAllMocks();

  vi.stubEnv(
    "AUTH_RATE_LIMIT_SECRET",
    TEST_SECRET,
  );

  mocks.consume.mockResolvedValue({
    allowed: true,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Authentication rate-limit enforcement", () => {
  it.each(["LOGIN", "REGISTER"] as const)(
    "permits an allowed %s attempt",
    async (operation) => {
      const result =
        await enforceAuthenticationRateLimit(
          operation,
          EMAIL,
        );

      expect(result).toBeNull();

      expect(mocks.consume).toHaveBeenCalledOnce();

      expect(mocks.consume).toHaveBeenCalledWith(
        createAuthenticationRateLimitKey(
          operation,
          EMAIL,
        ),
        operation,
      );
    },
  );

  it.each(["LOGIN", "REGISTER"] as const)(
    "privately rejects a limited %s attempt",
    async (operation) => {
      mocks.consume.mockResolvedValue({
        allowed: false,
        retryAfterSeconds: 120,
      });

      const response =
        await enforceAuthenticationRateLimit(
          operation,
          EMAIL,
        );

      expect(response).not.toBeNull();

      expect(response!.status).toBe(429);
      expectPrivate(response!);

      expect(
        response!.headers.get("Retry-After"),
      ).toBe("120");

      expect(await response!.json()).toEqual({
        success: false,
        message:
          "Too many authentication attempts. Please try again later.",
      });

      expect(mocks.logFailure)
        .not.toHaveBeenCalled();
    },
  );

  it.each([
    "",
    "   ",
    null,
    123,
    {},
    "a".repeat(1025),
    "é".repeat(513),
  ])("rejects invalid identifier %#", async (email) => {
    const response =
      await enforceAuthenticationRateLimit(
        "LOGIN",
        email,
      );

    expect(response).not.toBeNull();
    expect(response!.status).toBe(400);
    expectPrivate(response!);

    expect(mocks.consume)
      .not.toHaveBeenCalled();

    expect(mocks.logFailure)
      .not.toHaveBeenCalled();
  });

  it.each(["LOGIN", "REGISTER"] as const)(
    "fails closed when the %s counter store fails",
    async (operation) => {
      const sensitiveError =
        "synthetic-private-database-error";

      mocks.consume.mockRejectedValue(
        new Error(sensitiveError),
      );

      const response =
        await enforceAuthenticationRateLimit(
          operation,
          EMAIL,
        );

      expect(response).not.toBeNull();
      expect(response!.status).toBe(503);
      expectPrivate(response!);

      expect(await response!.text())
        .not.toContain(sensitiveError);

      expect(mocks.logFailure)
        .toHaveBeenCalledExactlyOnceWith(
          operation === "LOGIN"
            ? "login"
            : "register",
        );
    },
  );

  it("fails closed when the dedicated secret is missing", async () => {
    vi.stubEnv(
      "AUTH_RATE_LIMIT_SECRET",
      undefined,
    );

    const response =
      await enforceAuthenticationRateLimit(
        "LOGIN",
        EMAIL,
      );

    expect(response).not.toBeNull();
    expect(response!.status).toBe(503);
    expectPrivate(response!);

    expect(mocks.consume)
      .not.toHaveBeenCalled();

    expect(mocks.logFailure)
      .toHaveBeenCalledExactlyOnceWith("login");
  });

  it("fails closed when the dedicated secret is invalid", async () => {
    vi.stubEnv(
      "AUTH_RATE_LIMIT_SECRET",
      "invalid-secret",
    );

    const response =
      await enforceAuthenticationRateLimit(
        "REGISTER",
        EMAIL,
      );

    expect(response).not.toBeNull();
    expect(response!.status).toBe(503);
    expectPrivate(response!);

    expect(mocks.consume)
      .not.toHaveBeenCalled();

    expect(mocks.logFailure)
      .toHaveBeenCalledExactlyOnceWith("register");
  });

  it("passes a protected identifier rather than plaintext email", async () => {
    await enforceAuthenticationRateLimit(
      "LOGIN",
      "  USER@EXAMPLE.TEST  ",
    );

    const [key, operation] =
      mocks.consume.mock.calls[0];

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain(EMAIL);
    expect(operation).toBe("LOGIN");

    expect(key).toBe(
      createAuthenticationRateLimitKey(
        "LOGIN",
        EMAIL,
      ),
    );
  });
});

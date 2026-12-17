import { NextRequest } from "next/server";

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
  findUnique: vi.fn(),
  transaction: vi.fn(),
  verifyPassword: vi.fn(),
  hashPassword: vi.fn(),
  createToken: vi.fn(),
  logFailure: vi.fn(),
}));

vi.mock(
  "@/lib/auth/consumeAuthenticationRateLimit",
  () => ({
    consumeAuthenticationRateLimit: mocks.consume,
  }),
);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUnique,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/auth", () => ({
  verifyPassword: mocks.verifyPassword,
  hashPassword: mocks.hashPassword,
}));

vi.mock("@/lib/jwt", () => ({
  createToken: mocks.createToken,
}));

vi.mock("@/lib/auth/securityLogger", () => ({
  logAuthenticationFailure: mocks.logFailure,
}));

import { POST as login } from "@/app/api/auth/login/route";
import { POST as register } from "@/app/api/auth/register/route";

import {
  createAuthenticationRateLimitKey,
} from "@/lib/auth/createAuthenticationRateLimitKey";

const EMAIL = "user@example.test";

const loginBody = {
  email: EMAIL,
  password: "synthetic-password",
};

const registrationBody = {
  fullName: "Synthetic Test User",
  email: EMAIL,
  password: "synthetic-password",
  companyName: "Synthetic Test Organisation",
};

const endpoints = [
  {
    name: "login",
    operation: "LOGIN",
    handler: login,
    body: loginBody,
  },
  {
    name: "register",
    operation: "REGISTER",
    handler: register,
    body: registrationBody,
  },
] as const;

function request(
  endpoint: string,
  body: unknown,
) {
  return new NextRequest(
    `https://example.test/api/auth/${endpoint}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
}

function expectNoAuthenticationProcessing() {
  expect(mocks.findUnique).not.toHaveBeenCalled();
  expect(mocks.transaction).not.toHaveBeenCalled();
  expect(mocks.verifyPassword).not.toHaveBeenCalled();
  expect(mocks.hashPassword).not.toHaveBeenCalled();
  expect(mocks.createToken).not.toHaveBeenCalled();
}

function expectPrivateRejection(
  response: Response,
  status: number,
) {
  expect(response.status).toBe(status);

  expect(response.headers.get("Cache-Control"))
    .toBe("private, no-store, max-age=0");

  expect(response.headers.get("Pragma"))
    .toBe("no-cache");

  expect(response.headers.get("Set-Cookie"))
    .toBeNull();
}

beforeEach(() => {
  vi.resetAllMocks();

  vi.stubEnv("NODE_ENV", "production");

  vi.stubEnv(
    "AUTH_RATE_LIMIT_SECRET",
    "ab".repeat(32),
  );

  mocks.consume.mockResolvedValue({
    allowed: true,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Authentication endpoint rate-limit enforcement", () => {

  for (const endpoint of endpoints) {
    it(`${endpoint.name} rejects oversized request bodies before authentication`, async () => {
      const response = await endpoint.handler(
        request(endpoint.name, {
          ...endpoint.body,
          extra: "a".repeat(16384),
        }),
      );

      expectPrivateRejection(response, 400);

      expect(mocks.consume).not.toHaveBeenCalled();

      expectNoAuthenticationProcessing();
    });

    it(`${endpoint.name} rejects oversized raw identifiers before normalization`, async () => {
      const response = await endpoint.handler(
        request(endpoint.name, {
          ...endpoint.body,
          email:
            " ".repeat(1024) +
            EMAIL,
        }),
      );

      expectPrivateRejection(response, 400);

      expect(mocks.consume).not.toHaveBeenCalled();

      expectNoAuthenticationProcessing();
    });
  }

  for (const endpoint of endpoints) {
    it(`${endpoint.name} rejects rate-limited requests`, async () => {
      mocks.consume.mockResolvedValue({
        allowed: false,
        retryAfterSeconds: 120,
      });

      const response = await endpoint.handler(
        request(endpoint.name, endpoint.body),
      );

      expectPrivateRejection(response, 429);

      expect(response.headers.get("Retry-After"))
        .toBe("120");

      expect(await response.json()).toMatchObject({
        success: false,
      });

      expect(mocks.consume).toHaveBeenCalledOnce();

      expectNoAuthenticationProcessing();
    });

    it(`${endpoint.name} fails closed on counter failure`, async () => {
      mocks.consume.mockRejectedValue(
        new Error("synthetic-private-database-error"),
      );

      const response = await endpoint.handler(
        request(endpoint.name, endpoint.body),
      );

      expectPrivateRejection(response, 503);

      expect(await response.text())
        .not.toContain("synthetic-private-database-error");

      expect(mocks.logFailure)
        .toHaveBeenCalledExactlyOnceWith(endpoint.name);

      expectNoAuthenticationProcessing();
    });

    it(`${endpoint.name} fails closed without its secret`, async () => {
      vi.stubEnv(
        "AUTH_RATE_LIMIT_SECRET",
        undefined,
      );

      const response = await endpoint.handler(
        request(endpoint.name, endpoint.body),
      );

      expectPrivateRejection(response, 503);

      expect(mocks.consume).not.toHaveBeenCalled();

      expectNoAuthenticationProcessing();
    });

    it(`${endpoint.name} rejects oversized identifiers`, async () => {
      const response = await endpoint.handler(
        request(endpoint.name, {
          ...endpoint.body,
          email: "a".repeat(1025),
        }),
      );

      expectPrivateRejection(response, 400);

      expect(mocks.consume).not.toHaveBeenCalled();

      expectNoAuthenticationProcessing();
    });

    it(`${endpoint.name} validates required fields first`, async () => {
      const response = await endpoint.handler(
        request(endpoint.name, {}),
      );

      expectPrivateRejection(response, 400);

      expect(mocks.consume).not.toHaveBeenCalled();

      expectNoAuthenticationProcessing();
    });

    it(`${endpoint.name} uses a protected operation-specific key`, async () => {
      mocks.consume.mockResolvedValue({
        allowed: false,
        retryAfterSeconds: 120,
      });

      const response = await endpoint.handler(
        request(endpoint.name, {
          ...endpoint.body,
          email: "  USER@EXAMPLE.TEST  ",
        }),
      );

      expectPrivateRejection(response, 429);

      expect(mocks.consume)
        .toHaveBeenCalledExactlyOnceWith(
          createAuthenticationRateLimitKey(
            endpoint.operation,
            EMAIL,
          ),
          endpoint.operation,
        );

      expectNoAuthenticationProcessing();
    });
  }

  it("validates registration password policy before consuming an attempt", async () => {
    const response = await register(
      request("register", {
        ...registrationBody,
        password: "short",
      }),
    );

    expectPrivateRejection(response, 400);

    expect(await response.json()).toEqual({
      success: false,
      message:
        "Your password must contain at least 15 characters.",
    });

    expect(mocks.consume).not.toHaveBeenCalled();

    expectNoAuthenticationProcessing();
  });

  it("allows permitted login attempts to reach user lookup", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const response = await login(
      request("login", loginBody),
    );

    expectPrivateRejection(response, 401);

    expect(mocks.consume).toHaveBeenCalledOnce();
    expect(mocks.findUnique).toHaveBeenCalledOnce();

    expect(
      mocks.consume.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mocks.findUnique.mock.invocationCallOrder[0],
    );

    expect(mocks.createToken).not.toHaveBeenCalled();
  });

  it("preserves the existing login email lookup behaviour", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const submittedEmail = "USER@EXAMPLE.TEST";

    const response = await login(
      request("login", {
        ...loginBody,
        email: submittedEmail,
      }),
    );

    expectPrivateRejection(response, 401);

    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: {
        email: submittedEmail,
      },
      include: {
        organization: true,
      },
    });
  });

  it("allows permitted registration attempts to reach duplicate checking", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "synthetic-existing-user",
    });

    const response = await register(
      request("register", registrationBody),
    );

    expectPrivateRejection(response, 409);

    expect(mocks.consume).toHaveBeenCalledOnce();
    expect(mocks.findUnique).toHaveBeenCalledOnce();

    expect(
      mocks.consume.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mocks.findUnique.mock.invocationCallOrder[0],
    );

    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createToken).not.toHaveBeenCalled();
  });
});

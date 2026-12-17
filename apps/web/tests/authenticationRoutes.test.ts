import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  transaction: vi.fn(),
  verifyPassword: vi.fn(),
  hashPassword: vi.fn(),
  createToken: vi.fn(),
}));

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

// Existing authentication tests isolate the rate-limit guard.
// Dedicated route tests verify enforcement separately.
vi.mock(
  "@/lib/auth/enforceAuthenticationRateLimit",
  () => ({
    enforceAuthenticationRateLimit:
      async () => null,
  }),
);

import { POST as login } from "@/app/api/auth/login/route";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as logout } from "@/app/api/auth/logout/route";

const user = {
  id: "user-1",
  fullName: "Test User",
  email: "user@example.test",
  password: "test-password-hash",
  role: "USER",
  organizationId: "organization-1",
  organization: {
    id: "organization-1",
    name: "Test Organisation",
  },
};

function request(
  endpoint: string,
  body: string,
) {
  return new NextRequest(
    `https://example.test/api/auth/${endpoint}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body,
    },
  );
}

function expectPrivate(response: Response) {
  expect(response.headers.get("Cache-Control"))
    .toBe("private, no-store, max-age=0");

  expect(response.headers.get("Pragma"))
    .toBe("no-cache");
}

function expectNoDatabaseAccess() {
  expect(mocks.findUnique).not.toHaveBeenCalled();
  expect(mocks.transaction).not.toHaveBeenCalled();
  expect(mocks.hashPassword).not.toHaveBeenCalled();
  expect(mocks.verifyPassword).not.toHaveBeenCalled();
  expect(mocks.createToken).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NODE_ENV", "production");

  mocks.createToken.mockReturnValue(
    "test-session-token",
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Authentication request validation", () => {
  const endpoints = [
    ["login", login],
    ["register", register],
  ] as const;

  for (const [endpoint, handler] of endpoints) {
    it.each([
      "{invalid-json",
      "null",
      "[]",
      '"invalid"',
      "123",
      "true",
    ])(
      `${endpoint} rejects invalid body %s`,
      async (body) => {
        const response = await handler(
          request(endpoint, body),
        );

        expect(response.status).toBe(400);
        expectPrivate(response);
        expectNoDatabaseAccess();
      },
    );
  }
});

describe("Login API security", () => {
  it.each([
    {},
    { email: 123, password: "password" },
    { email: {}, password: "password" },
    { email: "user@example.test", password: [] },
    { email: "   ", password: "password" },
    { email: "user@example.test", password: "" },
  ])(
    "rejects invalid credentials input %j",
    async (body) => {
      const response = await login(
        request("login", JSON.stringify(body)),
      );

      expect(response.status).toBe(400);
      expectPrivate(response);
      expectNoDatabaseAccess();
    },
  );

  it("rejects an unknown user privately", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const response = await login(
      request("login", JSON.stringify({
        email: user.email,
        password: "incorrect-password",
      })),
    );

    expect(response.status).toBe(401);
    expectPrivate(response);

    expect(await response.json()).toEqual({
      success: false,
      message: "Invalid email or password.",
    });

    expect(mocks.createToken).not.toHaveBeenCalled();
    expect(response.headers.get("set-cookie"))
      .toBeNull();
  });

  it("rejects an incorrect password privately", async () => {
    mocks.findUnique.mockResolvedValue(user);
    mocks.verifyPassword.mockResolvedValue(false);

    const response = await login(
      request("login", JSON.stringify({
        email: user.email,
        password: "incorrect-password",
      })),
    );

    expect(response.status).toBe(401);
    expectPrivate(response);

    expect(await response.json()).toEqual({
      success: false,
      message: "Invalid email or password.",
    });

    expect(mocks.createToken).not.toHaveBeenCalled();
    expect(response.headers.get("set-cookie"))
      .toBeNull();
  });

  it("returns a private successful login with a secure cookie", async () => {
    mocks.findUnique.mockResolvedValue(user);
    mocks.verifyPassword.mockResolvedValue(true);

    const response = await login(
      request("login", JSON.stringify({
        email: user.email,
        password: "valid-password",
      })),
    );

    expect(response.status).toBe(200);
    expectPrivate(response);

    const body = await response.json();

    expect(body.success).toBe(true);
    expect(body.user.id).toBe(user.id);
    expect(body.user).not.toHaveProperty("password");
    expect(body).not.toHaveProperty("token");

    expect(mocks.verifyPassword)
      .toHaveBeenCalledWith(
        "valid-password",
        user.password,
      );

    const cookie =
      response.headers.get("set-cookie") ?? "";

    expect(cookie).toContain(
      "token=test-session-token",
    );

    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);
    expect(cookie).toMatch(/Max-Age=604800/i);
  });

  it("returns a private generic server error", async () => {
    vi.spyOn(console, "error")
      .mockImplementation(() => {});

    mocks.findUnique.mockRejectedValue(
      new Error("Internal database failure"),
    );

    const response = await login(
      request("login", JSON.stringify({
        email: user.email,
        password: "valid-password",
      })),
    );

    expect(response.status).toBe(500);
    expectPrivate(response);

    expect(await response.json()).toEqual({
      success: false,
      message: "Login failed.",
    });
  });
});

describe("Registration API security", () => {
  const registration = {
    fullName: "Test User",
    email: "user@example.test",
    password: "valid-test-password",
    companyName: "Test Organisation",
  };

  it("rejects missing required fields privately", async () => {
    const response = await register(
      request("register", "{}"),
    );

    expect(response.status).toBe(400);
    expectPrivate(response);
    expectNoDatabaseAccess();
  });

  it("rejects a short password privately", async () => {
    const response = await register(
      request("register", JSON.stringify({
        ...registration,
        password: "short",
      })),
    );

    expect(response.status).toBe(400);
    expectPrivate(response);
    expectNoDatabaseAccess();
  });

  it("rejects duplicate email registration privately", async () => {
    mocks.findUnique.mockResolvedValue({
      id: user.id,
    });

    const response = await register(
      request(
        "register",
        JSON.stringify(registration),
      ),
    );

    expect(response.status).toBe(409);
    expectPrivate(response);

    expect(mocks.transaction)
      .not.toHaveBeenCalled();

    expect(mocks.hashPassword)
      .not.toHaveBeenCalled();

    expect(mocks.createToken)
      .not.toHaveBeenCalled();
  });

  it("returns a private generic registration error", async () => {
    vi.spyOn(console, "error")
      .mockImplementation(() => {});

    mocks.findUnique.mockRejectedValue(
      new Error("Internal database failure"),
    );

    const response = await register(
      request(
        "register",
        JSON.stringify(registration),
      ),
    );

    expect(response.status).toBe(500);
    expectPrivate(response);

    expect(await response.json()).toEqual({
      success: false,
      message: "Registration failed. Please try again.",
    });
  });
});


describe("Registration transaction security", () => {
  const registration = {
    fullName: "Test Owner",
    email: "owner@example.test",
    password: "valid-test-password",
    companyName: "Test Organisation",
  };

  const organization = {
    id: "organization-1",
    name: registration.companyName,
  };

  const registeredUser = {
    id: "user-1",
    fullName: registration.fullName,
    email: registration.email,
    password: "test-password-hash",
    organizationId: organization.id,
    role: "USER",
  };

  const membership = {
    id: "membership-1",
    userId: registeredUser.id,
    organizationId: organization.id,
    role: "OWNER",
    active: true,
  };

  function setupRegistration() {
    const tx = {
      organization: {
        create: vi.fn().mockResolvedValue(
          organization,
        ),
      },
      user: {
        create: vi.fn().mockResolvedValue(
          registeredUser,
        ),
      },
      organizationMember: {
        create: vi.fn().mockResolvedValue(
          membership,
        ),
      },
    };

    mocks.findUnique.mockResolvedValue(null);

    mocks.hashPassword.mockResolvedValue(
      "test-password-hash",
    );

    mocks.transaction.mockImplementation(
      async (
        callback: (
          transaction: typeof tx,
        ) => Promise<unknown>,
      ) => callback(tx),
    );

    return tx;
  }

  function registrationRequest() {
    return request(
      "register",
      JSON.stringify(registration),
    );
  }


  it.each([
    ["short ASCII password", "a".repeat(14)],
    ["oversized ASCII password", "a".repeat(73)],
    ["short Unicode password", "😀".repeat(14)],
    ["oversized Unicode password", "😀".repeat(19)],
    ["whitespace-only password", " ".repeat(15)],
  ])("rejects %s before database access", async (_, password) => {
    const response = await register(
      request(
        "register",
        JSON.stringify({
          ...registration,
          password,
        }),
      ),
    );

    expect(response.status).toBe(400);
    expectPrivate(response);

    expect(mocks.findUnique)
      .not.toHaveBeenCalled();

    expect(mocks.hashPassword)
      .not.toHaveBeenCalled();

    expect(mocks.transaction)
      .not.toHaveBeenCalled();

    expect(mocks.createToken)
      .not.toHaveBeenCalled();
  });

  it.each([
    ["minimum ASCII length", "a".repeat(15)],
    ["maximum ASCII bytes", "a".repeat(72)],
    ["valid Unicode password", "😀".repeat(15)],
    ["maximum Unicode bytes", "😀".repeat(18)],
    ["leading and trailing spaces", " " + "a".repeat(13) + " "],
  ])("accepts %s without modifying the password", async (_, password) => {
    setupRegistration();

    const response = await register(
      request(
        "register",
        JSON.stringify({
          ...registration,
          password,
        }),
      ),
    );

    expect(response.status).toBe(201);
    expectPrivate(response);

    expect(mocks.hashPassword)
      .toHaveBeenCalledWith(password);

    expect(mocks.transaction)
      .toHaveBeenCalledTimes(1);
  });

  it("rejects the registration transaction when token signing fails", async () => {
    const tx = setupRegistration();

    let transactionCompleted = false;
    let transactionRejected = false;

    mocks.createToken.mockImplementation(() => {
      throw new Error("Synthetic token signing failure");
    });

    mocks.transaction.mockImplementation(
      async (
        callback: (
          transaction: typeof tx,
        ) => Promise<unknown>,
      ) => {
        try {
          const result = await callback(tx);
          transactionCompleted = true;
          return result;
        } catch (error) {
          transactionRejected = true;
          throw error;
        }
      },
    );

    const response = await register(registrationRequest());

    expect(response.status).toBe(500);
    expectPrivate(response);

    expect(transactionCompleted).toBe(false);
    expect(transactionRejected).toBe(true);

    expect(tx.organization.create).toHaveBeenCalledTimes(1);
    expect(tx.user.create).toHaveBeenCalledTimes(1);
    expect(tx.organizationMember.create).toHaveBeenCalledTimes(1);
    expect(mocks.createToken).toHaveBeenCalledTimes(1);

    expect(response.headers.get("set-cookie")).toBeNull();

    const body = await response.text();

    expect(body).not.toContain("Synthetic token signing failure");
    expect(body).not.toContain("test-password-hash");
  });

  it("generates the session token before the transaction completes", async () => {
    const tx = setupRegistration();
    const events: string[] = [];

    mocks.createToken.mockImplementation(() => {
      events.push("token-generated");
      return "test-session-token";
    });

    mocks.transaction.mockImplementation(
      async (
        callback: (
          transaction: typeof tx,
        ) => Promise<unknown>,
      ) => {
        events.push("transaction-started");

        const result = await callback(tx);

        events.push("transaction-completed");
        return result;
      },
    );

    const response = await register(registrationRequest());

    expect(response.status).toBe(201);
    expectPrivate(response);

    expect(events).toEqual([
      "transaction-started",
      "token-generated",
      "transaction-completed",
    ]);

    expect(
      tx.organizationMember.create.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mocks.createToken.mock.invocationCallOrder[0],
    );

    expect(response.headers.get("set-cookie"))
      .toContain("token=test-session-token");
  });

  it("does not expose a session when the database commit fails", async () => {
    const tx = setupRegistration();

    mocks.transaction.mockImplementation(
      async (
        callback: (
          transaction: typeof tx,
        ) => Promise<unknown>,
      ) => {
        await callback(tx);

        throw new Error("Synthetic database commit failure");
      },
    );

    const response = await register(registrationRequest());

    expect(response.status).toBe(500);
    expectPrivate(response);

    expect(mocks.createToken).toHaveBeenCalledTimes(1);
    expect(response.headers.get("set-cookie")).toBeNull();

    const body = await response.text();

    expect(body).not.toContain("test-session-token");
    expect(body).not.toContain("test-password-hash");
    expect(body).not.toContain("Synthetic database commit failure");
  });

  it("successfully registers an organisation privately", async () => {
    setupRegistration();

    const response = await register(
      registrationRequest(),
    );

    expect(response.status).toBe(201);
    expectPrivate(response);

    const body = await response.json();

    expect(body.success).toBe(true);
    expect(body.user.id).toBe(registeredUser.id);
    expect(body.organization.id).toBe(
      organization.id,
    );

    expect(body.membership).toEqual({
      id: membership.id,
      role: "OWNER",
      active: true,
    });

    expect(body.user).not.toHaveProperty(
      "password",
    );

    expect(body).not.toHaveProperty("token");

    expect(JSON.stringify(body)).not.toContain(
      "test-password-hash",
    );
  });

  it("hashes the password before persisting the user", async () => {
    const tx = setupRegistration();

    const response = await register(
      registrationRequest(),
    );

    expect(response.status).toBe(201);

    expect(mocks.hashPassword)
      .toHaveBeenCalledWith(
        registration.password,
      );

    expect(tx.user.create)
      .toHaveBeenCalledWith({
        data: expect.objectContaining({
          email: registration.email,
          password: "test-password-hash",
          organizationId: organization.id,
        }),
      });

    expect(
      mocks.hashPassword.mock.invocationCallOrder[0],
    ).toBeLessThan(
      tx.user.create.mock.invocationCallOrder[0],
    );
  });

  it("creates an active OWNER membership inside the transaction", async () => {
    const tx = setupRegistration();

    const response = await register(
      registrationRequest(),
    );

    expect(response.status).toBe(201);

    expect(mocks.transaction)
      .toHaveBeenCalledTimes(1);

    expect(tx.organization.create)
      .toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: registration.companyName,
          onboardingCompleted: true,
        }),
      });

    expect(tx.organizationMember.create)
      .toHaveBeenCalledWith({
        data: {
          userId: registeredUser.id,
          organizationId: organization.id,
          role: "OWNER",
          active: true,
        },
      });
  });

  it("does not issue a session when membership creation fails", async () => {
    const tx = setupRegistration();

    vi.spyOn(console, "error")
      .mockImplementation(() => {});

    tx.organizationMember.create
      .mockRejectedValue(
        new Error("Membership creation failed"),
      );

    const response = await register(
      registrationRequest(),
    );

    expect(response.status).toBe(500);
    expectPrivate(response);

    expect(mocks.createToken)
      .not.toHaveBeenCalled();

    expect(response.headers.get("set-cookie"))
      .toBeNull();

    expect(await response.json()).toEqual({
      success: false,
      message:
        "Registration failed. Please try again.",
    });
  });

  it("privately handles a concurrent registration conflict", async () => {
    setupRegistration();

    mocks.transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        "Unique constraint violation",
        {
          code: "P2002",
          clientVersion: "6.19.3",
        },
      ),
    );

    const response = await register(
      registrationRequest(),
    );

    expect(response.status).toBe(409);
    expectPrivate(response);

    expect(mocks.createToken)
      .not.toHaveBeenCalled();

    expect(response.headers.get("set-cookie"))
      .toBeNull();
  });

  it("issues a secure session after successful registration", async () => {
    setupRegistration();

    const response = await register(
      registrationRequest(),
    );

    expect(response.status).toBe(201);
    expectPrivate(response);

    expect(mocks.createToken)
      .toHaveBeenCalledWith({
        id: registeredUser.id,
        email: registeredUser.email,
        organizationId: organization.id,
        role: registeredUser.role,
      });

    const cookie =
      response.headers.get("set-cookie") ?? "";

    expect(cookie).toContain(
      "token=test-session-token",
    );

    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);
    expect(cookie).toMatch(/Max-Age=604800/i);
  });
});

describe("Logout API security", () => {
  it("privately expires the secure session cookie", async () => {
    const response = await logout();

    expect(response.status).toBe(200);
    expectPrivate(response);

    expect(await response.json()).toEqual({
      success: true,
      message: "Logged out successfully.",
    });

    const cookie =
      response.headers.get("set-cookie") ?? "";

    expect(cookie).toMatch(/token=;/i);
    expect(cookie).toMatch(/Max-Age=0/i);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);

    expectNoDatabaseAccess();
  });
});


describe("Authentication log confidentiality", () => {
  it.each([
    ["login", login],
    ["register", register],
  ] as const)(
    "does not expose sensitive %s exception content",
    async (operation, handler) => {
      const log = vi.spyOn(console, "error")
        .mockImplementation(() => {});

      try {
        const sensitiveValues = [
          "synthetic-private-password",
          "synthetic-private-token",
          "synthetic-database-credential",
          "private@example.test",
        ];

        const error = new Error(
          sensitiveValues.join(" "),
        );

        error.stack = sensitiveValues.join(" ");

        mocks.findUnique.mockRejectedValue(error);

        const response = await handler(
          request(
            operation,
            JSON.stringify({
              fullName: "Synthetic Test User",
              email: "user@example.test",
              password: "valid-test-passphrase",
              companyName: "Synthetic Test Company",
            }),
          ),
        );

        expect(response.status).toBe(500);
        expectPrivate(response);

        expect(log).toHaveBeenCalledTimes(1);

        const args = log.mock.calls[0];

        expect(args).toHaveLength(1);
        expect(typeof args[0]).toBe("string");

        expect(JSON.parse(args[0])).toMatchObject({
          event: "authentication.failure",
          operation,
          severity: "error",
        });

        const logged = JSON.stringify(args);
        const responseBody = await response.text();

        for (const value of sensitiveValues) {
          expect(logged).not.toContain(value);
          expect(responseBody).not.toContain(value);
        }

        expect(response.headers.get("set-cookie"))
          .toBeNull();
      } finally {
        log.mockRestore();
      }
    },
  );
});

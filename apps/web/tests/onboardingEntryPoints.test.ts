import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
  findUser: vi.fn(),
  organizationCreate: vi.fn(),
  userCreate: vi.fn(),
  membershipCreate: vi.fn(),
  transaction: vi.fn(),
  hash: vi.fn(),
  token: vi.fn(),
  rateLimit: vi.fn(),
  logFailure: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  useRouter: () => ({
    replace: mocks.replace,
    refresh: mocks.refresh,
  }),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUser,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/auth", () => ({
  hashPassword: mocks.hash,
}));

vi.mock("@/lib/jwt", () => ({
  createToken: mocks.token,
}));

vi.mock(
  "@/lib/auth/enforceAuthenticationRateLimit",
  () => ({
    enforceAuthenticationRateLimit: mocks.rateLimit,
  })
);

vi.mock("@/lib/auth/securityLogger", () => ({
  logAuthenticationFailure: mocks.logFailure,
}));

import HomePage from "@/app/page";
import RegisterPage from "@/app/register/page";
import LoginPage from "@/app/login/page";
import SignupPage from "@/app/signup/page";

import {
  POST as register,
} from "@/app/api/auth/register/route";

import {
  POST as executiveAI,
} from "@/app/api/executive-ai/route";

beforeEach(() => {
  vi.resetAllMocks();

  mocks.findUser.mockResolvedValue(null);
  mocks.hash.mockResolvedValue("test-password-hash");
  mocks.token.mockReturnValue("test-session-token");
  mocks.rateLimit.mockResolvedValue(null);

  mocks.organizationCreate.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      id: "synthetic-organization",
      trustScore: 0,
      complianceScore: 0,
    })
  );

  mocks.userCreate.mockResolvedValue({
    id: "synthetic-user",
    fullName: "Synthetic QA Administrator",
    email: "onboarding@example.invalid",
    role: "USER",
    password: "test-password-hash",
  });

  mocks.membershipCreate.mockResolvedValue({
    id: "synthetic-membership",
    role: "OWNER",
    active: true,
  });

  mocks.transaction.mockImplementation(
    async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        organization: {
          create: mocks.organizationCreate,
        },
        user: {
          create: mocks.userCreate,
        },
        organizationMember: {
          create: mocks.membershipCreate,
        },
      })
  );
});

function registrationRequest(
  overrides: Record<string, unknown> = {}
) {
  return new NextRequest(
    "http://localhost/api/auth/register",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fullName: "Synthetic QA Administrator",
        email: "onboarding@example.invalid",
        password: "A reasonably long test passphrase 2026!",
        companyName: "Synthetic Onboarding Organisation",
        ...overrides,
      }),
    }
  );
}

describe("Onboarding product integrity", () => {

  it.each([
    ["sign-in", LoginPage, "Welcome back", "Your next opportunity starts here."],
    ["registration", RegisterPage, "Create your workspace", "Every great enterprise begins with a foundation."],
  ] as const)("renders the shared Signature Fusion %s layout", (_name, Page, title, brandTitle) => {
    const html = renderToStaticMarkup(createElement(Page));

    expect(html).toContain('class="cos cos-auth cos-signature-auth"');
    expect(html).toContain('class="signature-mark"');
    expect(html).toContain('href="/"');
    expect(html).toContain("Back to homepage");
    expect(html).toContain('<h1 id="auth-title">' + title + '</h1>');
    expect(html).toContain('aria-labelledby="auth-title"');
    expect(html).toContain('<h2>' + brandTitle + '</h2>');
    expect(html).toContain('<p class="signature-auth-mobile-message">' + brandTitle + '</p>');
    expect(html).toContain("establish verified regulatory compliance");
  });

  it("communicates the brand vision without presenting planned capabilities as available", () => {
    const html = renderToStaticMarkup(createElement(HomePage));

    expect(html).toContain("Build trust. Connect globally. Grow confidently.");
    expect(html).toContain("A stronger foundation for your business.");
    expect(html).toContain("Our vision for a connected global business ecosystem");
    expect(html).toContain("industry-specific");
    expect(html).toContain("dedicated AI Copilot");
    expect(html).toMatch(/Business discovery, marketplace exchange and the AI Copilot are\s+planned capabilities, not yet available\./);
    expect(html).toContain('href="/register"');
    expect(html).toContain('href="/login"');
    expect(html).toContain("establish regulatory compliance or financial eligibility.");
    expect(html).not.toContain("Talk to your AI Copilot");
  });

  it("renders labelled login fields and the registration link", () => {
    const html = renderToStaticMarkup(createElement(LoginPage));

    expect(html).toContain('for="login-email"');
    expect(html).toContain('for="login-password"');
    expect(html.toLowerCase()).toContain('autocomplete="current-password"');
    expect(html).toContain('href="/register"');
  });

  it("preserves all supported registration fields with visible labels", () => {
    const html = renderToStaticMarkup(createElement(RegisterPage));

    for (const name of [
      "fullName", "email", "password", "companyName",
      "tradingName", "registrationNumber", "website",
      "industry", "country", "employees",
    ]) {
      expect(html).toContain('name="' + name + '"');
    }

    expect(html).toContain('for="register-name"');
    expect(html).toContain('for="register-password"');
    expect(html).toContain('aria-describedby="signup-password-requirements"');
    expect(html).toContain('for="register-employees"');
    expect(html).toContain('href="/login"');
  });

  it("uses the backend-supported canonical registration form", () => {
    const html = renderToStaticMarkup(
      createElement(RegisterPage)
    );

    expect(html).toContain('name="companyName"');
    expect(html).toContain('name="password"');
    expect(html).toContain('name="country"');
    expect(html).toContain('name="employees"');
    expect(html).toContain("document verification");
    expect(html).not.toContain("Launch ComplianceOS");
    expect(html).not.toContain("Digital Trust Score");
  });

  it("redirects the signup alias to canonical registration", () => {
    SignupPage();

    expect(mocks.redirect)
      .toHaveBeenCalledWith("/register");
  });

  it("creates the owner workspace without assigning unsupported scores", async () => {
    const response = await register(registrationRequest());
    const body = await response.json();

    expect(response.status).toBe(201);

    const data =
      mocks.organizationCreate.mock.calls[0][0].data;

    expect(data).not.toHaveProperty("trustScore");
    expect(data).not.toHaveProperty("complianceScore");

    expect(data).toMatchObject({
      country: null,
      employeeCount: null,
      onboardingCompleted: true,
    });

    expect(body.organization)
      .not.toHaveProperty("trustScore");

    expect(body.organization)
      .not.toHaveProperty("complianceScore");

    expect(body.user)
      .not.toHaveProperty("password");

    expect(body.membership.role).toBe("OWNER");
    const cookie = response.headers.get("set-cookie");

    expect(cookie).toContain("token=test-session-token");
    expect(cookie).toContain("HttpOnly");
  });

  it("preserves an explicitly supplied country and zero employee count", async () => {
    const response = await register(
      registrationRequest({
        country: "South Africa",
        employees: 0,
      })
    );

    expect(response.status).toBe(201);

    expect(
      mocks.organizationCreate.mock.calls[0][0].data
    ).toMatchObject({
      country: "South Africa",
      employeeCount: 0,
    });
  });

  it.each([
    "",
    -1,
    1.5,
    "invalid",
    2147483648,
  ])("does not invent an employee count for %j", async employees => {
    const response = await register(
      registrationRequest({ employees })
    );

    expect(response.status).toBe(201);

    expect(
      mocks.organizationCreate.mock.calls[0][0].data.employeeCount
    ).toBeNull();
  });

  it("withholds unsupported Executive AI requests", async () => {
    const response = await executiveAI();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.success).toBe(false);

    expect(
      response.headers.get("cache-control")
    ).toContain("no-store");

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.findUser).not.toHaveBeenCalled();
  });
});

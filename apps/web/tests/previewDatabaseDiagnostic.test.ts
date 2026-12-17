import { NextRequest } from "next/server";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { GET } from "@/app/api/internal/preview-db-check/route";

const previewRef = "odcuycqxohsavpnhwzgi";
const productionRef = "foufvcynwzgbhvokfvfi";

const secret = "synthetic-diagnostic-secret";

function pooler(
  project: string,
  port = 5432,
): string {
  return `postgresql://postgres.${project}:synthetic-password@aws-0-eu-west-1.pooler.supabase.com:${port}/postgres?schema=public`;
}

function request(
  authorization?: string,
): NextRequest {
  return new NextRequest(
    "http://localhost:3000/api/internal/preview-db-check",
    {
      headers: authorization
        ? { authorization }
        : {},
    },
  );
}

function authorisedRequest(): NextRequest {
  return request(`Bearer ${secret}`);
}

describe("Preview database diagnostic security", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("PREVIEW_DIAGNOSTIC_SECRET", secret);
    vi.stubEnv("DATABASE_URL", pooler(previewRef, 6543));
    vi.stubEnv("DIRECT_URL", pooler(previewRef));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects production execution", async () => {
    vi.stubEnv("VERCEL_ENV", "production");

    const response = await GET(authorisedRequest());

    expect(response.status).toBe(404);
  });

  it("rejects development execution", async () => {
    vi.stubEnv("VERCEL_ENV", "development");

    const response = await GET(authorisedRequest());

    expect(response.status).toBe(404);
  });

  it("rejects execution without an environment", async () => {
    vi.stubEnv("VERCEL_ENV", undefined);

    const response = await GET(authorisedRequest());

    expect(response.status).toBe(404);
  });

  it("fails closed when the secret is missing", async () => {
    vi.stubEnv("PREVIEW_DIAGNOSTIC_SECRET", undefined);

    const response = await GET(authorisedRequest());

    expect(response.status).toBe(503);
  });

  it("rejects missing authorisation", async () => {
    const response = await GET(request());

    expect(response.status).toBe(401);
  });

  it("rejects incorrect authorisation", async () => {
    const response = await GET(
      request("Bearer incorrect-secret"),
    );

    expect(response.status).toBe(401);
  });

  it("rejects oversized authorisation", async () => {
    const response = await GET(
      request(`Bearer ${"a".repeat(4097)}`),
    );

    expect(response.status).toBe(401);
  });

  it("verifies the expected Preview pooler connections", async () => {
    const response = await GET(authorisedRequest());

    expect(response.status).toBe(200);

    expect(await response.json()).toEqual({
      previewEnvironment: true,
      databaseUrlMatches: true,
      directUrlMatches: true,
      databaseMappingVerified: true,
    });
  });

  it("verifies a valid direct Preview connection", async () => {
    vi.stubEnv(
      "DIRECT_URL",
      `postgresql://postgres:synthetic-password@db.${previewRef}.supabase.co:5432/postgres`,
    );

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      directUrlMatches: true,
      databaseMappingVerified: true,
    });
  });

  it("detects a Production database target", async () => {
    vi.stubEnv("DATABASE_URL", pooler(productionRef));

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      databaseUrlMatches: false,
      databaseMappingVerified: false,
    });
  });

  it("detects a Production migration target", async () => {
    vi.stubEnv("DIRECT_URL", pooler(productionRef));

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      directUrlMatches: false,
      databaseMappingVerified: false,
    });
  });

  it("rejects a transaction pooler migration connection", async () => {
    vi.stubEnv("DIRECT_URL", pooler(previewRef, 6543));

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      directUrlMatches: false,
      databaseMappingVerified: false,
    });
  });

  it("detects missing connection configuration", async () => {
    vi.stubEnv("DATABASE_URL", undefined);
    vi.stubEnv("DIRECT_URL", undefined);

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      databaseUrlMatches: false,
      directUrlMatches: false,
      databaseMappingVerified: false,
    });
  });

  it("rejects an unrecognised database hostname", async () => {
    vi.stubEnv(
      "DATABASE_URL",
      pooler(previewRef).replace(
        "aws-0-eu-west-1.pooler.supabase.com",
        "unexpected.example.com",
      ),
    );

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      databaseUrlMatches: false,
      databaseMappingVerified: false,
    });
  });

  it("rejects an unexpected database schema", async () => {
    vi.stubEnv(
      "DATABASE_URL",
      pooler(previewRef).replace(
        "schema=public",
        "schema=unexpected",
      ),
    );

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      databaseUrlMatches: false,
      databaseMappingVerified: false,
    });
  });

  it("rejects duplicate connection options", async () => {
    vi.stubEnv(
      "DATABASE_URL",
      `${pooler(previewRef)}&schema=public`,
    );

    const response = await GET(authorisedRequest());

    expect(await response.json()).toMatchObject({
      databaseUrlMatches: false,
      databaseMappingVerified: false,
    });
  });

  it("returns private responses without exposing credentials", async () => {
    const response = await GET(authorisedRequest());

    expect(response.headers.get("Cache-Control"))
      .toBe("private, no-store, max-age=0");

    expect(response.headers.get("Pragma"))
      .toBe("no-cache");

    const body = await response.text();

    expect(body).not.toContain(secret);
    expect(body).not.toContain("synthetic-password");
    expect(body).not.toContain(previewRef);
    expect(body).not.toContain("supabase.com");
    expect(body).not.toContain("postgresql://");
  });
});

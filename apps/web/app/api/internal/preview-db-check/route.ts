import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";

import { privateJson } from "@/lib/http/privateResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPECTED_PROJECT = "odcuycqxohsavpnhwzgi";

function authorised(
  supplied: string | null,
  secret: string,
): boolean {
  if (!supplied || supplied.length > 4096) {
    return false;
  }

  const actual = createHash("sha256")
    .update(supplied)
    .digest();

  const expected = createHash("sha256")
    .update(`Bearer ${secret}`)
    .digest();

  return timingSafeEqual(actual, expected);
}

function inspectConnection(
  value: string | undefined,
  migrationConnection: boolean,
): boolean {
  if (!value) return false;

  try {
    const parsed = new URL(value);

    if (
      !["postgresql:", "postgres:"].includes(
        parsed.protocol,
      ) ||
      parsed.pathname !== "/postgres" ||
      !parsed.password ||
      parsed.hash
    ) {
      return false;
    }

    const permittedOptions = new Set([
      "schema",
      "pgbouncer",
      "connection_limit",
      "pool_timeout",
      "connect_timeout",
      "sslmode",
      "statement_cache_size",
    ]);

    const seenOptions = new Set<string>();

    for (const [name, option] of parsed.searchParams) {
      if (
        !permittedOptions.has(name) ||
        seenOptions.has(name)
      ) {
        return false;
      }

      if (name === "schema" && option !== "public") {
        return false;
      }

      seenOptions.add(name);
    }

    const username =
      decodeURIComponent(parsed.username);

    const port = parsed.port || "5432";

    const direct =
      parsed.hostname ===
        `db.${EXPECTED_PROJECT}.supabase.co` &&
      username === "postgres" &&
      port === "5432";

    const pooler =
      parsed.hostname ===
        "aws-0-eu-west-1.pooler.supabase.com" &&
      username === `postgres.${EXPECTED_PROJECT}` &&
      (
        port === "5432" ||
        (!migrationConnection && port === "6543")
      );

    return direct || pooler;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  if (process.env.VERCEL_ENV !== "preview") {
    return privateJson(
      { error: "Not found." },
      { status: 404 },
    );
  }

  const secret = process.env.PREVIEW_DIAGNOSTIC_SECRET;

  if (!secret) {
    return privateJson(
      { error: "Diagnostic unavailable." },
      { status: 503 },
    );
  }

  if (
    !authorised(
      request.headers.get("authorization"),
      secret,
    )
  ) {
    return privateJson(
      { error: "Unauthorized." },
      { status: 401 },
    );
  }

  const databaseUrlMatches = inspectConnection(
    process.env.DATABASE_URL,
    false,
  );

  const directUrlMatches = inspectConnection(
    process.env.DIRECT_URL,
    true,
  );

  return privateJson(
    {
      previewEnvironment: true,
      databaseUrlMatches,
      directUrlMatches,
      databaseMappingVerified:
        databaseUrlMatches && directUrlMatches,
    },
    { status: 200 },
  );
}

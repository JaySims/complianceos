
import { NextRequest } from "next/server";
import { privateJson } from "@/lib/http/privateResponse";

import {
  cleanupExpiredUploadIntents,
} from "@/lib/documents/cleanupExpiredUploadIntents";

import {
  cleanupExpiredAuthenticationRateLimits,
} from "@/lib/auth/cleanupExpiredAuthenticationRateLimits";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    return privateJson(
      { error: "Scheduled cleanup is not configured." },
      { status: 503 },
    );
  }

  const authorization = request.headers.get("authorization");

  if (authorization !== `Bearer ${cronSecret}`) {
    return privateJson(
      { error: "Unauthorized." },
      { status: 401 },
    );
  }

  const [documents, authentication] =
    await Promise.allSettled([
      cleanupExpiredUploadIntents(),
      cleanupExpiredAuthenticationRateLimits(),
    ]);

  if (documents.status === "rejected") {
    return privateJson(
      { error: "Upload-intent cleanup failed." },
      { status: 500 },
    );
  }

  if (authentication.status === "rejected") {
    return privateJson(
      { error: "Authentication rate-limit cleanup failed." },
      { status: 500 },
    );
  }

  return privateJson(
    {
      success: true,
      ...documents.value,
      authenticationRateLimits: authentication.value,
    },
    { status: 200 },
  );
}

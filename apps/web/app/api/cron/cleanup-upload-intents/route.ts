
import { NextRequest } from "next/server";
import { privateJson } from "@/lib/http/privateResponse";

import {
  cleanupExpiredUploadIntents,
} from "@/lib/documents/cleanupExpiredUploadIntents";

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

  try {
    const result = await cleanupExpiredUploadIntents();

    return privateJson(
      {
        success: true,
        ...result,
      },
      {
        status: 200,
      },
    );
  } catch {
    return privateJson(
      { error: "Upload-intent cleanup failed." },
      { status: 500 },
    );
  }
}

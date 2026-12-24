import { privateJson } from "@/lib/http/privateResponse";

export async function POST() {
  return privateJson(
    {
      success: false,
      message:
        "Executive AI is unavailable until evidence-backed intelligence is enabled.",
    },
    { status: 503 }
  );
}

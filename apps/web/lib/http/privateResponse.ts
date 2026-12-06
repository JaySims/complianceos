import { NextResponse } from "next/server";

export const PRIVATE_CACHE_CONTROL =
  "private, no-store, max-age=0";

export function privateHeaders(
  initialHeaders?: HeadersInit,
): Headers {
  const headers = new Headers(initialHeaders);

  headers.set("Cache-Control", PRIVATE_CACHE_CONTROL);
  headers.set("Pragma", "no-cache");

  return headers;
}

export function privateJson<T>(
  body: T,
  init: ResponseInit = {},
) {
  return NextResponse.json(body, {
    ...init,
    headers: privateHeaders(init.headers),
  });
}

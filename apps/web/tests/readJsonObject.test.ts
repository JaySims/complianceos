import {
  describe,
  expect,
  it,
} from "vitest";

import {
  MAX_JSON_BODY_BYTES,
  readJsonObject,
} from "@/lib/http/readJsonObject";

function request(
  body: BodyInit | null,
  headers?: HeadersInit,
): Request {
  return new Request(
    "https://example.test/api/auth/login",
    {
      method: "POST",
      headers,
      body,
    },
  );
}

function streamRequest(
  chunks: Uint8Array[],
  headers?: HeadersInit,
): Request {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }

      controller.close();
    },
  });

  const init: RequestInit & {
    duplex: "half";
  } = {
    method: "POST",
    body: stream,
    headers,
    duplex: "half",
  };

  return new Request(
    "https://example.test/api/auth/login",
    init,
  );
}

describe("Bounded JSON object parsing", () => {
  it("accepts a valid JSON object", async () => {
    expect(
      await readJsonObject(
        request('{"email":"user@example.test"}'),
      ),
    ).toEqual({
      email: "user@example.test",
    });
  });

  it("accepts an empty JSON object", async () => {
    expect(
      await readJsonObject(request("{}")),
    ).toEqual({});
  });

  it.each([
    "",
    "{",
    "null",
    "[]",
    "123",
    "true",
    '"text"',
  ])("rejects invalid object body %j", async (body) => {
    expect(
      await readJsonObject(request(body)),
    ).toBeNull();
  });

  it("rejects a missing request body", async () => {
    expect(
      await readJsonObject(request(null)),
    ).toBeNull();
  });

  it("accepts a body at the exact byte limit", async () => {
    const body =
      '{"value":"' +
      "a".repeat(MAX_JSON_BODY_BYTES - 12) +
      '"}';

    expect(
      Buffer.byteLength(body, "utf8"),
    ).toBe(MAX_JSON_BODY_BYTES);

    expect(
      await readJsonObject(request(body)),
    ).not.toBeNull();
  });

  it("rejects a body exceeding the limit by one byte", async () => {
    const body =
      '{"value":"' +
      "a".repeat(MAX_JSON_BODY_BYTES - 11) +
      '"}';

    expect(
      Buffer.byteLength(body, "utf8"),
    ).toBe(MAX_JSON_BODY_BYTES + 1);

    expect(
      await readJsonObject(request(body)),
    ).toBeNull();
  });

  it("rejects excessive declared Content-Length", async () => {
    expect(
      await readJsonObject(
        request("{}", {
          "Content-Length":
            String(MAX_JSON_BODY_BYTES + 1),
        }),
      ),
    ).toBeNull();
  });

  it.each([
    "-1",
    "1.5",
    "abc",
    "1, 2",
    "999999999999999999999999",
  ])("rejects invalid declared length %j", async (length) => {
    expect(
      await readJsonObject(
        request("{}", {
          "Content-Length": length,
        }),
      ),
    ).toBeNull();
  });

  it("does not trust a falsely small declared length", async () => {
    const body =
      '{"value":"' +
      "a".repeat(MAX_JSON_BODY_BYTES) +
      '"}';

    expect(
      await readJsonObject(
        request(body, {
          "Content-Length": "2",
        }),
      ),
    ).toBeNull();
  });

  it("enforces UTF-8 byte length rather than character count", async () => {
    const body = JSON.stringify({
      value: "😀".repeat(4096),
    });

    expect(body.length)
      .toBeLessThan(MAX_JSON_BODY_BYTES);

    expect(
      Buffer.byteLength(body, "utf8"),
    ).toBeGreaterThan(MAX_JSON_BODY_BYTES);

    expect(
      await readJsonObject(request(body)),
    ).toBeNull();
  });

  it("accepts JSON delivered across multiple chunks", async () => {
    const encoder = new TextEncoder();

    expect(
      await readJsonObject(
        streamRequest([
          encoder.encode('{"value":'),
          encoder.encode('"test"}'),
        ]),
      ),
    ).toEqual({
      value: "test",
    });
  });

  it("accepts a multibyte character split across chunks", async () => {
    const bytes = new TextEncoder().encode(
      '{"value":"😀"}',
    );

    expect(
      await readJsonObject(
        streamRequest(
          Array.from(
            bytes,
            (byte) => Uint8Array.of(byte),
          ),
        ),
      ),
    ).toEqual({
      value: "😀",
    });
  });

  it("rejects cumulative stream overflow", async () => {
    expect(
      await readJsonObject(
        streamRequest([
          new Uint8Array(8192),
          new Uint8Array(8192),
          new Uint8Array(1),
        ]),
      ),
    ).toBeNull();
  });

  it("rejects invalid UTF-8", async () => {
    expect(
      await readJsonObject(
        streamRequest([
          Uint8Array.of(
            0x7b,
            0x22,
            0xff,
            0x22,
            0x7d,
          ),
        ]),
      ),
    ).toBeNull();
  });

  it("rejects request stream failures", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(
          new Error("Synthetic stream failure"),
        );
      },
    });

    const init: RequestInit & {
      duplex: "half";
    } = {
      method: "POST",
      body: stream,
      duplex: "half",
    };

    const req = new Request(
      "https://example.test/api/auth/login",
      init,
    );

    expect(
      await readJsonObject(req),
    ).toBeNull();
  });

  it("rejects an already consumed request body", async () => {
    const req = request("{}");

    await req.text();

    expect(
      await readJsonObject(req),
    ).toBeNull();
  });
});

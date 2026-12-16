import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  logAuthenticationFailure,
} from "@/lib/auth/securityLogger";

describe("Authentication security logger", () => {
  beforeEach(() => {
    vi.spyOn(console, "error")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function readEvent() {
    const calls = vi.mocked(console.error).mock.calls;

    expect(calls).toHaveLength(1);
    expect(calls[0]).toHaveLength(1);
    expect(typeof calls[0][0]).toBe("string");

    return JSON.parse(calls[0][0]);
  }

  it.each(["login", "register"] as const)(
    "records a controlled %s failure event",
    (operation) => {
      logAuthenticationFailure(operation);

      const event = readEvent();

      expect(event).toMatchObject({
        event: "authentication.failure",
        operation,
        severity: "error",
      });

      expect(Object.keys(event).sort()).toEqual([
        "correlationId",
        "event",
        "operation",
        "severity",
        "timestamp",
      ]);
    },
  );

  it("records a valid timestamp", () => {
    logAuthenticationFailure("login");

    const event = readEvent();

    expect(
      new Date(event.timestamp).toISOString(),
    ).toBe(event.timestamp);
  });

  it("generates unique correlation identifiers", () => {
    logAuthenticationFailure("login");
    logAuthenticationFailure("login");

    const calls = vi.mocked(console.error).mock.calls;

    const first = JSON.parse(calls[0][0]);
    const second = JSON.parse(calls[1][0]);

    expect(first.correlationId).toMatch(
      /^[0-9a-f-]{36}$/i,
    );

    expect(first.correlationId)
      .not.toBe(second.correlationId);
  });

  it("does not record an unrecognised operation value", () => {
    const sensitiveValue =
      "synthetic-sensitive-password-value";

    logAuthenticationFailure(
      sensitiveValue as unknown as "login",
    );

    const event = readEvent();

    expect(event.operation).toBe("unknown");

    expect(JSON.stringify(event))
      .not.toContain(sensitiveValue);
  });

  it("does not propagate logging failures", () => {
    vi.mocked(console.error).mockImplementation(() => {
      throw new Error("Synthetic logging failure");
    });

    expect(() => {
      logAuthenticationFailure("register");
    }).not.toThrow();
  });
});

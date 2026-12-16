import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  getDatabaseLogLevels,
} from "@/lib/databaseLoggingPolicy";

describe("Database diagnostic logging policy", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("NODE_ENV", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("retains local development diagnostics", () => {
    vi.stubEnv("NODE_ENV", "development");

    expect(getDatabaseLogLevels()).toEqual([
      "error",
      "warn",
    ]);
  });

  it.each([
    "production",
    "test",
    undefined,
  ])(
    "disables raw diagnostics for NODE_ENV %s",
    (environment) => {
      vi.stubEnv("NODE_ENV", environment);

      expect(getDatabaseLogLevels()).toEqual([]);
    },
  );

  it.each([
    "preview",
    "production",
    "development",
  ])(
    "disables raw diagnostics in Vercel %s",
    (environment) => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("VERCEL_ENV", environment);

      expect(getDatabaseLogLevels()).toEqual([]);
    },
  );

  it("disables diagnostics when the Vercel flag is present", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "1");

    expect(getDatabaseLogLevels()).toEqual([]);
  });
});

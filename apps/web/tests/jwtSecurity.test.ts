import jwt from "jsonwebtoken";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  createToken,
  createUploadIntentToken,
  verifyToken,
  SESSION_TOKEN_PURPOSE,
  UPLOAD_TOKEN_PURPOSE,
} from "@/lib/jwt";

const TEST_SECRET = "complianceos-jwt-test-secret-only";

const sessionPayload = {
  id: "user-1",
  email: "user@example.test",
  organizationId: "organization-1",
  role: "USER",
};

describe("ComplianceOS JWT security", () => {
  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", TEST_SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates a valid purpose-bound session token", () => {
    const token = createToken(sessionPayload);
    const decoded = verifyToken(token);

    expect(decoded.id).toBe(sessionPayload.id);
    expect(decoded.email).toBe(sessionPayload.email);
    expect(decoded.purpose).toBe(SESSION_TOKEN_PURPOSE);
  });

  it("uses HS256 for session tokens", () => {
    const token = createToken(sessionPayload);
    expect(jwt.decode(token, { complete: true })?.header.alg)
      .toBe("HS256");
  });

  it("preserves the seven-day session lifetime", () => {
    const decoded = verifyToken(createToken(sessionPayload));

    expect(decoded.exp! - decoded.iat!)
      .toBe(7 * 24 * 60 * 60);
  });

  it("prevents callers overriding the session purpose", () => {
    const token = createToken({
      ...sessionPayload,
      purpose: UPLOAD_TOKEN_PURPOSE,
    });

    expect(verifyToken(token).purpose)
      .toBe(SESSION_TOKEN_PURPOSE);
  });

  it("creates a purpose-bound upload token", () => {
    const token = createUploadIntentToken({
      userId: "user-1",
      organizationId: "organization-1",
      purpose: SESSION_TOKEN_PURPOSE,
    });

    const decoded = jwt.verify(token, TEST_SECRET, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;

    expect(decoded.purpose).toBe(UPLOAD_TOKEN_PURPOSE);
    expect(decoded.exp! - decoded.iat!).toBe(600);
  });

  it("rejects upload tokens as session tokens", () => {
    const token = createUploadIntentToken(sessionPayload);

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects legacy tokens without an explicit purpose", () => {
    const token = jwt.sign(sessionPayload, TEST_SECRET, {
      algorithm: "HS256",
      expiresIn: "7d",
    });

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects expired session tokens", () => {
    const token = jwt.sign(
      {
        ...sessionPayload,
        purpose: SESSION_TOKEN_PURPOSE,
      },
      TEST_SECRET,
      { algorithm: "HS256", expiresIn: -1 },
    );

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects tokens signed with an incorrect secret", () => {
    const token = jwt.sign(
      {
        ...sessionPayload,
        purpose: SESSION_TOKEN_PURPOSE,
      },
      "incorrect-test-secret",
      { algorithm: "HS256", expiresIn: "7d" },
    );

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects tokens signed using HS384", () => {
    const token = jwt.sign(
      {
        ...sessionPayload,
        purpose: SESSION_TOKEN_PURPOSE,
      },
      TEST_SECRET,
      { algorithm: "HS384", expiresIn: "7d" },
    );

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects tokens signed using HS512", () => {
    const token = jwt.sign(
      {
        ...sessionPayload,
        purpose: SESSION_TOKEN_PURPOSE,
      },
      TEST_SECRET,
      { algorithm: "HS512", expiresIn: "7d" },
    );

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects tokens without an expiration claim", () => {
    const token = jwt.sign(
      {
        ...sessionPayload,
        purpose: SESSION_TOKEN_PURPOSE,
      },
      TEST_SECRET,
      { algorithm: "HS256" },
    );

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects tokens without a valid user identity", () => {
    const token = createToken({
      ...sessionPayload,
      id: "",
    });

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects tokens without a valid email identity", () => {
    const token = createToken({
      ...sessionPayload,
      email: "",
    });

    expect(() => verifyToken(token)).toThrow();
  });

  it("rejects malformed tokens", () => {
    expect(() => verifyToken("invalid-token")).toThrow();
  });

  it("fails closed when JWT_SECRET is missing", () => {
    const token = createToken(sessionPayload);

    vi.stubEnv("JWT_SECRET", "");

    expect(() => createToken(sessionPayload)).toThrow();
    expect(() => createUploadIntentToken({})).toThrow();
    expect(() => verifyToken(token)).toThrow();
  });
});

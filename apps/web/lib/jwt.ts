import jwt from "jsonwebtoken";

export const SESSION_TOKEN_PURPOSE = "compliance-session";
export const UPLOAD_TOKEN_PURPOSE = "compliance-document-upload";

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || !secret.trim()) {
    throw new Error("JWT_SECRET is not configured.");
  }

  return secret;
}

export function createToken(payload: object) {
  return jwt.sign(
    {
      ...payload,
      purpose: SESSION_TOKEN_PURPOSE,
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      expiresIn: "7d",
    },
  );
}

export function createUploadIntentToken(payload: object) {
  return jwt.sign(
    {
      ...payload,
      purpose: UPLOAD_TOKEN_PURPOSE,
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      expiresIn: "10m",
    },
  );
}

export function verifyToken(token: string) {
  const decoded = jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
  });

  if (
    typeof decoded !== "object" ||
    decoded === null ||
    decoded.purpose !== SESSION_TOKEN_PURPOSE ||
    typeof decoded.id !== "string" ||
    decoded.id.trim().length === 0 ||
    typeof decoded.email !== "string" ||
    decoded.email.trim().length === 0 ||
    typeof decoded.exp !== "number"
  ) {
    throw new Error("Invalid session token.");
  }

  return decoded;
}

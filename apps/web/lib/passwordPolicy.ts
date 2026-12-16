export const MIN_PASSWORD_LENGTH = 15;
export const MAX_PASSWORD_BYTES = 72;

export const PASSWORD_REQUIREMENTS =
  "Use at least 15 characters and no more than 72 UTF-8 bytes.";

export function getPasswordCharacterCount(
  password: string,
): number {
  return Array.from(password).length;
}

export function getPasswordByteLength(
  password: string,
): number {
  return new TextEncoder().encode(password).length;
}

export function validateNewPassword(
  password: unknown,
): string | null {
  if (
    typeof password !== "string" ||
    password.trim().length === 0
  ) {
    return "Please create your ComplianceOS password.";
  }

  // Reject unpaired UTF-16 surrogate code units.
  // Valid supplementary Unicode characters remain supported.
  if (/[\uD800-\uDFFF]/u.test(password)) {
    return "Your password contains invalid Unicode characters.";
  }

  if (
    getPasswordCharacterCount(password) <
    MIN_PASSWORD_LENGTH
  ) {
    return "Your password must contain at least 15 characters.";
  }

  if (
    getPasswordByteLength(password) >
    MAX_PASSWORD_BYTES
  ) {
    return "Your password must not exceed 72 UTF-8 bytes.";
  }

  return null;
}

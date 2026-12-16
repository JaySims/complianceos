import bcrypt from "bcryptjs";

import {
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  hashPassword,
  verifyPassword,
} from "@/lib/auth";

import {
  hashPassword as compatibilityHashPassword,
  verifyPassword as compatibilityVerifyPassword,
} from "@/lib/password";

describe("ComplianceOS real password hashing", () => {
  const password = "a unique test passphrase";
  let hashedPassword: string;

  beforeAll(async () => {
    hashedPassword = await hashPassword(password);
  }, 15000);

  it("creates a bcrypt hash rather than plaintext", () => {
    expect(hashedPassword).not.toBe(password);
    expect(hashedPassword).toHaveLength(60);
    expect(hashedPassword.startsWith("$2")).toBe(true);
  });

  it("retains the bcrypt cost factor of twelve", () => {
    expect(bcrypt.getRounds(hashedPassword)).toBe(12);
  });

  it("verifies the correct password", async () => {
    expect(
      await verifyPassword(password, hashedPassword),
    ).toBe(true);
  }, 15000);

  it("rejects an incorrect password", async () => {
    expect(
      await verifyPassword(
        "incorrect test passphrase",
        hashedPassword,
      ),
    ).toBe(false);
  }, 15000);

  it("uses a different salt for each password hash", async () => {
    const secondHash = await hashPassword(password);

    expect(secondHash).not.toBe(hashedPassword);

    expect(
      await verifyPassword(password, secondHash),
    ).toBe(true);
  }, 15000);

  it.each([
    ["short password", "a".repeat(14)],
    ["oversized ASCII password", "a".repeat(73)],
    ["oversized Unicode password", "😀".repeat(19)],
    ["whitespace-only password", " ".repeat(15)],
  ])("rejects %s at the hashing boundary", async (_, value) => {
    await expect(
      hashPassword(value),
    ).rejects.toThrow();
  });

  it("preserves leading and trailing whitespace", async () => {
    const value = " a unique test passphrase ";
    const hash = await hashPassword(value);

    expect(
      await verifyPassword(value, hash),
    ).toBe(true);

    expect(
      await verifyPassword(value.trim(), hash),
    ).toBe(false);
  }, 15000);

  it("hashes and verifies exactly 72 ASCII bytes", async () => {
    const value = "a".repeat(72);
    const hash = await hashPassword(value);

    expect(
      await verifyPassword(value, hash),
    ).toBe(true);

    expect(
      await verifyPassword("a".repeat(71) + "b", hash),
    ).toBe(false);
  }, 15000);

  it("hashes and verifies exactly 72 Unicode bytes", async () => {
    const value = "😀".repeat(18);
    const hash = await hashPassword(value);

    expect(
      await verifyPassword(value, hash),
    ).toBe(true);
  }, 15000);

  it("preserves compatibility with existing short passwords", async () => {
    const legacyPassword = "legacy12";

    const legacyHash =
      await bcrypt.hash(legacyPassword, 12);

    expect(
      await verifyPassword(legacyPassword, legacyHash),
    ).toBe(true);

    await expect(
      hashPassword(legacyPassword),
    ).rejects.toThrow();
  }, 15000);

  it("rejects oversized passwords through compatibility exports", async () => {
    await expect(
      compatibilityHashPassword("a".repeat(73)),
    ).rejects.toThrow();
  });

  it("uses the centralised password verification implementation", () => {
    expect(compatibilityHashPassword).toBe(hashPassword);
    expect(compatibilityVerifyPassword).toBe(verifyPassword);
  });
});


describe("Password hashing Unicode boundary", () => {
  it("rejects malformed Unicode before hashing", async () => {
    const value = "a".repeat(15) + "\uD800";

    await expect(
      hashPassword(value),
    ).rejects.toThrow(
      "Your password contains invalid Unicode characters.",
    );
  });
});

import {
  describe,
  expect,
  it,
} from "vitest";

import {
  getPasswordByteLength,
  getPasswordCharacterCount,
  validateNewPassword,
} from "@/lib/passwordPolicy";

describe("ComplianceOS password policy", () => {
  it.each([
    undefined,
    null,
    123,
    {},
    [],
    "",
    " ".repeat(15),
  ])("rejects invalid password input %j", (value) => {
    expect(validateNewPassword(value)).not.toBeNull();
  });

  it("rejects a 14-character password", () => {
    expect(
      validateNewPassword("a".repeat(14)),
    ).not.toBeNull();
  });

  it("accepts a 15-character password", () => {
    expect(
      validateNewPassword("a".repeat(15)),
    ).toBeNull();
  });

  it("accepts exactly 72 ASCII bytes", () => {
    expect(
      validateNewPassword("a".repeat(72)),
    ).toBeNull();
  });

  it("rejects 73 ASCII bytes", () => {
    expect(
      validateNewPassword("a".repeat(73)),
    ).not.toBeNull();
  });

  it("accepts a passphrase containing spaces", () => {
    expect(
      validateNewPassword("a long unique passphrase"),
    ).toBeNull();
  });

  it("counts leading and trailing spaces", () => {
    const password = " " + "a".repeat(13) + " ";

    expect(
      getPasswordCharacterCount(password),
    ).toBe(15);

    expect(
      validateNewPassword(password),
    ).toBeNull();
  });

  it("counts Unicode code points correctly", () => {
    expect(
      getPasswordCharacterCount("😀".repeat(15)),
    ).toBe(15);
  });

  it("rejects 14 Unicode code points", () => {
    expect(
      validateNewPassword("😀".repeat(14)),
    ).not.toBeNull();
  });

  it("accepts Unicode within the byte limit", () => {
    expect(
      validateNewPassword("😀".repeat(15)),
    ).toBeNull();
  });

  it("accepts exactly 72 Unicode bytes", () => {
    const password = "😀".repeat(18);

    expect(
      getPasswordByteLength(password),
    ).toBe(72);

    expect(
      validateNewPassword(password),
    ).toBeNull();
  });

  it("rejects Unicode exceeding the byte limit", () => {
    expect(
      validateNewPassword("😀".repeat(19)),
    ).not.toBeNull();
  });

  it("accepts mixed Unicode and ASCII passwords", () => {
    expect(
      validateNewPassword("a".repeat(14) + "😀"),
    ).toBeNull();
  });

  it("does not require uppercase or special characters", () => {
    expect(
      validateNewPassword("lowercasepassphrase"),
    ).toBeNull();
  });
});


describe("Password Unicode boundary security", () => {
  it("rejects an unpaired high surrogate", () => {
    const value = "a".repeat(15) + "\uD800";

    expect(validateNewPassword(value))
      .toBe("Your password contains invalid Unicode characters.");
  });

  it("rejects an unpaired low surrogate", () => {
    const value = "a".repeat(15) + "\uDC00";

    expect(validateNewPassword(value))
      .toBe("Your password contains invalid Unicode characters.");
  });

  it("rejects malformed surrogate sequences", () => {
    const value = "a".repeat(15) + "\uD800x\uDC00";

    expect(validateNewPassword(value))
      .toBe("Your password contains invalid Unicode characters.");
  });

  it("accepts correctly paired supplementary Unicode", () => {
    const value = "\uD83D\uDE00".repeat(15);

    expect(validateNewPassword(value)).toBeNull();
  });

  it("accepts the valid Unicode replacement character", () => {
    const value = "a".repeat(15) + "\uFFFD";

    expect(validateNewPassword(value)).toBeNull();
  });
});

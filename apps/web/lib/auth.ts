import bcrypt from "bcryptjs";

import {
  validateNewPassword,
} from "@/lib/passwordPolicy";

const PASSWORD_HASH_ROUNDS = 12;

export async function hashPassword(password: string) {
  const passwordError =
    validateNewPassword(password);

  if (passwordError) {
    throw new Error(passwordError);
  }

  return await bcrypt.hash(
    password,
    PASSWORD_HASH_ROUNDS,
  );
}

export async function verifyPassword(
  password: string,
  hashedPassword: string
) {
  return await bcrypt.compare(password, hashedPassword);
}

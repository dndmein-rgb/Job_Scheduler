import argon2 from "argon2";

// argon2id with OWASP-recommended parameters (memory 19 MiB, 2 iterations, 1 lane).
const HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, HASH_OPTIONS);
}

export function verifyPassword(hash: string, plain: string): Promise<boolean> {
  return argon2.verify(hash, plain);
}

/**
 * A real hash of a random value, computed once at boot. Login verifies against
 * this when the email is unknown, so response time doesn't reveal whether
 * the account exists.
 */
export const DUMMY_HASH = await argon2.hash(
  `dummy-${Math.random().toString(36)}`,
  HASH_OPTIONS,
);
import { hash, verify } from "@node-rs/argon2";

// argon2id is algorithm value 2 in @node-rs/argon2 (const enums can't be imported under isolatedModules).
const ARGON2ID = 2;

// argon2id with OWASP-recommended parameters (memory 19 MiB, 2 iterations, 1 lane).
const HASH_OPTIONS = {
  algorithm: ARGON2ID,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, HASH_OPTIONS);
}

export function verifyPassword(hashed: string, plain: string): Promise<boolean> {
  return verify(hashed, plain);
}

/**
 * A real hash of a random value, computed once at boot. Login verifies against
 * this when the email is unknown, so response time doesn't reveal whether
 * the account exists.
 */
export const DUMMY_HASH = await hash(
  `dummy-${Math.random().toString(36)}`,
  HASH_OPTIONS,
);
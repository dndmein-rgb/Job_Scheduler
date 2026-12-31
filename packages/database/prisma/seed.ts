import { createPrismaClient } from "../src/client.js";
import { hash, Algorithm } from "@node-rs/argon2";
import "dotenv/config";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const prisma = createPrismaClient({ connectionString: url });

// Only the bootstrap admin is seeded. Everyone else signs up and verifies by email.
const SEED_ADMIN = {
  email: "admin.a@example.com",
  role: "ADMIN" as const,
  tenantId: "tenant-a",
};

async function main() {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error("SEED_PASSWORD must be set and at least 12 characters");
  }

  const passwordHash = await hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  // Seeded accounts are trusted, so they skip email verification.
  const verifiedAt = new Date();

  await prisma.user.upsert({
    where: { email: SEED_ADMIN.email },
    update: { role: SEED_ADMIN.role, tenantId: SEED_ADMIN.tenantId, passwordHash, emailVerifiedAt: verifiedAt },
    create: { ...SEED_ADMIN, passwordHash, emailVerifiedAt: verifiedAt },
  });
  console.log(`seeded ${SEED_ADMIN.email} (ADMIN, verified)`);

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
import { createPrismaClient } from "../src/client.js";
import { hash } from "argon2";
import "dotenv/config";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const prisma = createPrismaClient({ connectionString: url });

const SEED_USERS = [
  { email: "admin.a@example.com", role: "ADMIN", tenantId: "tenant-a" },
  { email: "user.a@example.com", role: "USER", tenantId: "tenant-a" },
  { email: "admin.b@example.com", role: "ADMIN", tenantId: "tenant-b" },
  { email: "user.b@example.com", role: "USER", tenantId: "tenant-b" },
] as const;

async function main() {
  // Read the shared dev password from the environment, never from source.
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error("SEED_PASSWORD must be set and at least 12 characters");
  }

  const passwordHash = await hash(password, { type: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });

  for (const u of SEED_USERS) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { role: u.role, tenantId: u.tenantId, passwordHash },
      create: { ...u, passwordHash },
    });
    console.log(`seeded ${u.email} (${u.role}, ${u.tenantId})`);
  }
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
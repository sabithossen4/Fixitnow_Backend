import { db } from "./app/db";
import bcrypt from "bcryptjs";
import { z } from "zod";
async function seed() {
  const email = z.email().parse(process.env.ADMIN_EMAIL).toLowerCase();
  const password = z.string().min(16).max(64).parse(process.env.ADMIN_PASSWORD);
  const existing = await db.user.findUnique({
    where: { email },
    select: { role: true, password: true },
  });
  if (existing) {
    if (
      existing.role !== "ADMIN" ||
      !(await bcrypt.compare(password, existing.password))
    )
      throw Error("Admin conflict");
  } else
    await db.user.create({
      data: {
        email,
        password: await bcrypt.hash(password, 12),
        name: "FixItNow Admin",
        role: "ADMIN",
      },
    });
  for (const name of ["Plumbing", "Electrical", "Cleaning", "Painting"])
    await db.category.upsert({ where: { name }, update: {}, create: { name } });
  console.log("Seed ready");
}
seed()
  .catch(() => {
    console.error("Check admin credentials and migrations");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

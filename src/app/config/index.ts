import "dotenv/config";
import { z } from "zod";
const env = z
  .object({
    NODE_ENV: z
      .enum(["production", "development", "test"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    DATABASE_URL: z.url(),
    JWT_SECRET: z.string().min(32),
  })
  .safeParse(process.env);
if (!env.success)
  throw Error(
    "Missing or invalid configuration: " +
      env.error.issues.map((i) => i.path.join(".")).join(", "),
  );
export default {
  nodeEnv: env.data.NODE_ENV,
  port: env.data.PORT,
  url: env.data.DATABASE_URL,
  secret: env.data.JWT_SECRET,
};

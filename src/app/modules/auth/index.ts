import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import config from "../../config";
const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z
    .string()
    .min(8)
    .refine((p) => !bcrypt.truncates(p), "Maximum 72 bytes"),
});
api.post("/auth/register", async (req, res) => {
  const { password, ...data } = credentials
    .extend({ name, role: z.enum(["CUSTOMER", "TECHNICIAN"]) })
    .parse(req.body);
  ok(
    res,
    await db.user.create({
      data: { ...data, password: await bcrypt.hash(password, 12) },
    }),
    201,
  );
});
api.post("/auth/login", async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  const user = await db.user.findUnique({
    where: { email },
    select: { password: true, id: true, status: true, role: true },
  });
  check(
    user && (await bcrypt.compare(password, user.password)),
    401,
    "Invalid email or password",
  );
  check(user.status === "ACTIVE", 403, "Account banned");
  ok(res, {
    role: user.role,
    token: jwt.sign({}, config.secret, {
      subject: user.id,
      expiresIn: "2h",
      algorithm: "HS256",
    }),
  });
});
api.get("/auth/me", guard(), async (req, res) =>
  ok(res, await db.user.findUniqueOrThrow({ where: { id: req.actor.id } })),
);
export default api;

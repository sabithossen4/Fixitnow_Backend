import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
export async function technician(userId: string) {
  const profile = await db.technicianProfile.findUnique({ where: { userId } });
  check(profile, 409, "Create your technician profile first");
  return profile;
}
api.put("/technician/profile", guard("TECHNICIAN"), async (req, res) => {
  const userId = req.actor.id;
  const data = z
    .strictObject({
      bio: description.optional(),
      location: name,
      experience: z.number().int().min(0).max(100),
      skills: z.array(name).min(1).max(50),
    })
    .parse(req.body);
  ok(
    res,
    await db.technicianProfile.upsert({
      where: { userId },
      update: data,
      create: { userId, ...data },
    }),
  );
});
api.get("/technician/profile", guard("TECHNICIAN"), async (req, res) =>
  ok(res, await technician(req.actor.id)),
);
export default api;

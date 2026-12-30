import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
api.patch("/users/me", guard("CUSTOMER"), async (req, res) => {
  const data = z
    .strictObject({
      name: name.optional(),
      phone: z
        .string()
        .regex(/^\+?[0-9]{7,15}$/)
        .optional(),
      address: description.optional(),
      image: z.url({ protocol: /^https?$/ }).optional(),
    })
    .refine((v) => Object.keys(v).length > 0)
    .parse(req.body);
  ok(res, await db.user.update({ where: { id: req.actor.id }, data }));
});
api.get("/admin/users", guard("ADMIN"), async (req, res) =>
  ok(res, await db.user.findMany({ where: { role: { not: "ADMIN" } } })),
);
api.patch("/admin/users/:id", guard("ADMIN"), async (req, res) => {
  const data = z
    .strictObject({ status: z.enum(["ACTIVE", "BANNED"]) })
    .parse(req.body);
  ok(
    res,
    await db.user.update({
      where: { id: id.parse(req.params.id), role: { not: "ADMIN" } },
      data,
    }),
  );
});
api.get("/admin/bookings", guard("ADMIN"), async (req, res) =>
  ok(res, await db.booking.findMany({ orderBy: { createdAt: "desc" } })),
);
export default api;

import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
import { technician } from "../technician";
const service = z.strictObject({
  title: name,
  description,
  categoryId: id,
  price: z.number().min(0.01).max(999999).multipleOf(0.01),
  isActive: z.boolean().optional(),
});
api.get("/technician/services", guard("TECHNICIAN"), async (req, res) =>
  ok(
    res,
    await db.service.findMany({
      where: { technicianId: (await technician(req.actor.id)).id },
    }),
  ),
);
api.post("/technician/services", guard("TECHNICIAN"), async (req, res) => {
  const data = service.parse(req.body);
  const { id: technicianId } = await technician(req.actor.id);
  await db.category.findUniqueOrThrow({
    where: { id: data.categoryId, isActive: true },
  });
  ok(res, await db.service.create({ data: { ...data, technicianId } }), 201);
});
api.patch("/technician/services/:id", guard("TECHNICIAN"), async (req, res) => {
  const data = service
    .partial()
    .refine((v) => Object.keys(v).length > 0)
    .parse(req.body);
  if (data.categoryId)
    await db.category.findUniqueOrThrow({
      where: { id: data.categoryId, isActive: true },
    });
  ok(
    res,
    await db.service.update({
      where: {
        id: id.parse(req.params.id),
        technicianId: (await technician(req.actor.id)).id,
      },
      data,
    }),
  );
});
export default api;

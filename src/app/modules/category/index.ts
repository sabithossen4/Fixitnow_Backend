import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
const category = z.strictObject({
  name,
  description: description.optional(),
  isActive: z.boolean().optional(),
});
api.get("/categories", async (req, res) =>
  ok(res, await db.category.findMany({ where: { isActive: true } })),
);
api.get("/admin/categories", guard("ADMIN"), async (req, res) =>
  ok(res, await db.category.findMany()),
);
api.post("/admin/categories", guard("ADMIN"), async (req, res) =>
  ok(res, await db.category.create({ data: category.parse(req.body) }), 201),
);
api.patch("/admin/categories/:id", guard("ADMIN"), async (req, res) =>
  ok(
    res,
    await db.category.update({
      where: { id: id.parse(req.params.id) },
      data: category
        .partial()
        .refine((v) => Object.keys(v).length > 0)
        .parse(req.body),
    }),
  ),
);
export default api;

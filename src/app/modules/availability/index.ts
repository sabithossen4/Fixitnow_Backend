import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
import { technician } from "../technician";
api.put("/technician/availability", guard("TECHNICIAN"), async (req, res) => {
  const time = z.iso.datetime({ offset: true }).transform((t) => new Date(t));
  const { startTime, endTime } = z
    .strictObject({ startTime: time, endTime: time })
    .parse(req.body);
  check(
    startTime > new Date() && endTime > startTime,
    400,
    "Expected an ordered future time range",
  );
  const { id: technicianId } = await technician(req.actor.id);
  const slot = await db.$transaction(
    async (tx) => {
      check(
        !(await tx.availabilitySlot.findFirst({
          where: {
            technicianId,
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        })),
        409,
        "Overlapping availability",
      );
      return tx.availabilitySlot.create({
        data: { technicianId, startTime, endTime },
      });
    },
    { isolationLevel: "Serializable" },
  );
  ok(res, slot, 201);
});
api.get("/technician/availability", guard("TECHNICIAN"), async (req, res) =>
  ok(
    res,
    await db.availabilitySlot.findMany({
      where: { technicianId: (await technician(req.actor.id)).id },
      orderBy: { startTime: "asc" },
    }),
  ),
);
export default api;

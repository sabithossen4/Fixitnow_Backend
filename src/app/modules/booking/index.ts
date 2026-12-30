import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
api.post("/bookings", guard("CUSTOMER"), async (req, res) => {
  const data = z
    .strictObject({
      serviceId: id,
      availabilitySlotId: id,
      address: description,
      notes: description.optional(),
    })
    .parse(req.body);
  const result = await db.$transaction(async (tx) => {
    const service = await tx.service.findUniqueOrThrow({
      where: {
        id: data.serviceId,
        isActive: true,
        category: { isActive: true },
        technician: { user: { status: "ACTIVE" } },
      },
    });
    const { technicianId, price } = service;
    const claim = await tx.availabilitySlot.updateMany({
      where: {
        id: data.availabilitySlotId,
        technicianId,
        isAvailable: true,
        startTime: { gt: new Date() },
      },
      data: { isAvailable: false },
    });
    check(claim.count, 409, "Slot unavailable for this service");
    return tx.booking.create({
      data: {
        ...data,
        customerId: req.actor.id,
        technicianId,
        totalAmount: price,
      },
    });
  });
  ok(res, result, 201);
});
api.get("/bookings", guard("CUSTOMER"), async (req, res) =>
  ok(
    res,
    await db.booking.findMany({
      where: { customerId: req.actor.id },
      include: { service: true, availabilitySlot: true },
    }),
  ),
);
api.get("/bookings/:id", guard("CUSTOMER"), async (req, res) =>
  ok(
    res,
    await db.booking.findUniqueOrThrow({
      where: { id: id.parse(req.params.id), customerId: req.actor.id },
      include: { service: true, availabilitySlot: true },
    }),
  ),
);
api.get("/technician/bookings", guard("TECHNICIAN"), async (req, res) =>
  ok(
    res,
    await db.booking.findMany({
      where: { technician: { userId: req.actor.id } },
      include: { service: true, availabilitySlot: true },
    }),
  ),
);

export default api;

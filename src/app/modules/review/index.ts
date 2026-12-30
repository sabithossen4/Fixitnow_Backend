import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
api.post("/reviews", guard("CUSTOMER"), async (req, res) => {
  const data = z
    .strictObject({
      bookingId: id,
      rating: z.number().int().min(1).max(5),
      comment: description.optional(),
    })
    .parse(req.body);
  const customerId = req.actor.id;
  const booking = await db.booking.findUniqueOrThrow({
    where: { id: data.bookingId, customerId },
  });
  check(
    booking.status === "COMPLETED",
    409,
    "Complete the job before reviewing",
  );
  ok(
    res,
    await db.review.create({
      data: { ...data, customerId, technicianId: booking.technicianId },
    }),
    201,
  );
});
export default api;

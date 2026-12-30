import { sandbox } from "../payment/stripe";
import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
api.patch("/technician/bookings/:id", guard("TECHNICIAN"), async (req, res) => {
  const { status } = z
    .strictObject({
      status: z.enum(["ACCEPTED", "DECLINED", "IN_PROGRESS", "COMPLETED"]),
    })
    .parse(req.body);
  const before = {
    ACCEPTED: "REQUESTED",
    DECLINED: "REQUESTED",
    IN_PROGRESS: "PAID",
    COMPLETED: "IN_PROGRESS",
  } as const;
  const bookingId = id.parse(req.params.id);
  ok(
    res,
    await db.$transaction(async (tx) => {
      const booking = await tx.booking.findUniqueOrThrow({
        where: { id: bookingId, technician: { userId: req.actor.id } },
      });
      check(
        booking.status === before[status],
        409,
        "Invalid booking transition",
      );
      const [updated] = await tx.booking.updateManyAndReturn({
        where: { id: booking.id, status: booking.status },
        data: { status },
      });
      check(updated, 409, "Booking status changed");
      if (status === "DECLINED")
        await tx.availabilitySlot.update({
          where: { id: booking.availabilitySlotId },
          data: { isAvailable: true },
        });
      return updated;
    }),
  );
});
api.patch("/bookings/:id/cancel", guard("CUSTOMER"), async (req, res) => {
  const bookingId = id.parse(req.params.id);
  z.strictObject({}).parse(req.body ?? {});
  ok(
    res,
    await db.$transaction(
      async (tx) => {
        const booking = await tx.booking.findUniqueOrThrow({
          where: { id: bookingId, customerId: req.actor.id },
        });
        check(
          ["REQUESTED", "ACCEPTED", "PAID"].includes(booking.status),
          409,
          "Cannot cancel this booking",
        );
        const [updated] = await tx.booking.updateManyAndReturn({
          where: { id: booking.id, status: booking.status },
          data: { status: "CANCELLED" },
        });
        check(updated, 409, "Booking status changed");
        const pending = await tx.payment.findFirst({
          where: { bookingId, status: { not: "COMPLETED" } },
        });
        if (pending?.transactionId) {
          const stripe = sandbox();
          check(stripe, 503, "Stripe unavailable");
          const intent = await stripe.paymentIntents
            .retrieve(pending.transactionId)
            .catch(() => null);
          check(
            intent &&
              !intent.livemode &&
              intent.metadata.bookingId === bookingId,
            502,
            "Cannot verify pending intent",
          );
          check(
            intent.status !== "succeeded",
            409,
            "Verify payment first, then cancel",
          );
          if (intent.status !== "canceled") {
            const result = await stripe.paymentIntents
              .cancel(intent.id)
              .catch(() => null);
            check(
              result?.status === "canceled",
              409,
              "Cannot cancel pending payment",
            );
          }
          await tx.payment.update({
            where: { id: pending.id },
            data: { status: "FAILED" },
          });
        }
        await tx.availabilitySlot.update({
          where: { id: booking.availabilitySlotId },
          data: { isAvailable: true },
        });
        return updated;
      },
      { timeout: 30000 },
    ),
  );
});
export default api;

import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
import { sandbox } from "./stripe";
import { Problem } from "../../http";
import type Stripe from "stripe";
function client() {
  const stripe = sandbox();
  check(stripe, 503, "Stripe test credentials required");
  return stripe;
}
async function gateway(action: () => Promise<Stripe.PaymentIntent>) {
  try {
    return await action();
  } catch {
    throw new Problem(502, "Stripe request failed");
  }
}
api.post("/payments/create", guard("CUSTOMER"), async (req, res) => {
  const { bookingId } = z.strictObject({ bookingId: id }).parse(req.body);
  const customerId = req.actor.id;
  const booking = await db.booking.findUniqueOrThrow({
    where: { id: bookingId, customerId },
  });
  check(booking.status === "ACCEPTED", 409, "Expected an accepted booking");
  const stripe = client();
  const amount = booking.totalAmount.mul(100).toNumber();
  const saved = await db.payment.findFirst({
    where: { bookingId },
    orderBy: { createdAt: "desc" },
  });
  const intent = await gateway(() =>
    saved?.transactionId
      ? stripe.paymentIntents.retrieve(saved.transactionId)
      : stripe.paymentIntents.create(
          {
            amount,
            currency: "bdt",
            allowed_payment_method_types: ["card"],
            metadata: { bookingId, customerId },
          },
          { idempotencyKey: "booking-" + bookingId },
        ),
  );
  check(
    !intent.livemode &&
      intent.amount === amount &&
      intent.currency === "bdt" &&
      intent.metadata.bookingId === bookingId,
    409,
    "Unexpected intent",
  );
  const payment = await db.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: bookingId, status: "ACCEPTED" },
      data: { status: "ACCEPTED" },
    });
    return tx.payment.upsert({
      where: { transactionId: intent.id },
      create: {
        bookingId,
        transactionId: intent.id,
        amount: booking.totalAmount,
        provider: "STRIPE",
        method: "card",
      },
      update: {},
    });
  });
  res.set("Cache-Control", "no-store");
  ok(res, { payment, clientSecret: intent.client_secret }, 201);
});
api.post("/payments/confirm", guard("CUSTOMER"), async (req, res) => {
  const { paymentId } = z.strictObject({ paymentId: id }).parse(req.body);
  const payment = await db.payment.findUniqueOrThrow({
    where: { id: paymentId, booking: { customerId: req.actor.id } },
    include: { booking: true },
  });
  check(payment.transactionId, 409, "Missing Stripe intent");
  const stripe = client();
  const intent = await gateway(() =>
    stripe.paymentIntents.retrieve(payment.transactionId!),
  );
  check(
    !intent.livemode &&
      intent.metadata.bookingId === payment.bookingId &&
      intent.metadata.customerId === req.actor.id &&
      intent.currency === payment.currency.toLowerCase() &&
      intent.amount === payment.amount.mul(100).toNumber() &&
      payment.booking.totalAmount.equals(payment.amount),
    409,
    "Payment details mismatch",
  );
  const success =
    intent.status === "succeeded" && intent.amount_received === intent.amount;
  const failed =
    intent.status === "canceled" ||
    (!!intent.last_payment_error &&
      intent.status === "requires_payment_method");
  ok(
    res,
    await db.$transaction(async (tx) => {
      const { bookingId } = payment;
      await tx.$queryRaw`SELECT id FROM bookings WHERE id=${bookingId} FOR UPDATE`;
      const current = await tx.payment.findUniqueOrThrow({
        where: { id: paymentId },
      });
      if (current.status === "COMPLETED") return current;
      if (success) {
        const booked = await tx.booking.findUniqueOrThrow({
          where: { id: bookingId },
        });
        check(
          ["ACCEPTED", "CANCELLED"].includes(booked.status),
          409,
          "Booking cannot be paid",
        );
        if (booked.status === "ACCEPTED")
          await tx.booking.update({
            where: { id: bookingId },
            data: { status: "PAID" },
          });
        return tx.payment.update({
          where: { id: paymentId },
          data: { paidAt: new Date(), status: "COMPLETED" },
        });
      }
      return tx.payment.update({
        where: { id: paymentId },
        data: { status: failed ? "FAILED" : "PENDING" },
      });
    }),
  );
});
api.get("/payments", guard("CUSTOMER"), async (req, res) =>
  ok(
    res,
    await db.payment.findMany({
      where: { booking: { customerId: req.actor.id } },
      orderBy: { createdAt: "desc" },
    }),
  ),
);
api.get("/payments/:id", guard("CUSTOMER"), async (req, res) =>
  ok(
    res,
    await db.payment.findUniqueOrThrow({
      where: {
        id: id.parse(req.params.id),
        booking: { customerId: req.actor.id },
      },
    }),
  ),
);
export default api;

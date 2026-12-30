import "dotenv/config";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import Stripe from "stripe";
const base =
  process.env.TEST_URL || "http://localhost:" + (process.env.PORT || 5000);
const prefix = base + "/api/v1";
const unique = randomUUID();
let count = 0;
async function call(method, path, token, body, expected = 200) {
  const response = await fetch(
    path.startsWith("/") ? base + path : prefix + "/" + path,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(body),
    },
  );
  const json = await response.json();
  assert.equal(
    response.status,
    expected,
    method + " " + path + " " + response.status + " " + json.message,
  );
  assert.equal(json.success, expected < 400);
  if (expected >= 400) assert.ok(json.errorDetails);
  assert.ok(!JSON.stringify(json).includes('"password":'));
  count++;
  return json.data;
}
const get = (p, t, n) => call("GET", p, t, undefined, n);
const post = (p, t, b, n) => call("POST", p, t, b, n);
const patch = (p, t, b, n) => call("PATCH", p, t, b, n);
const put = (p, t, b, n) => call("PUT", p, t, b, n);
await get("/");
await get("health");
const malformed = await fetch(prefix + "/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=iso-8859-1" },
  body: "{}",
});
assert.equal(malformed.status, 415);
assert.ok((await malformed.json()).errorDetails);
count++;
for (const query of [
  "rating=",
  "minPrice=0xff",
  "maxPrice=1e2",
  "rating=3&rating=4",
])
  await get("services?" + query, null, 400);
await get("missing", null, 404);
await get("auth/me", "invalid", 401);
await post("auth/register", null, {}, 400);
const login = async (credentials) =>
  (await post("auth/login", null, credentials)).token;
const admin = await login({
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
});
async function register(role) {
  const credentials = {
    email: randomUUID() + "@example.org",
    password: randomUUID(),
  };
  const data = { ...credentials, name: "QA " + role, role };
  await post("auth/register", null, { ...data, role: "ADMIN" }, 400);
  const user = await post("auth/register", null, data, 201);
  await post("auth/register", null, data, 409);
  await post("auth/login", null, { ...credentials, password: unique }, 401);
  return { ...user, token: await login(credentials) };
}
const customer = await register("CUSTOMER"),
  c = customer.token,
  t = (await register("TECHNICIAN")).token,
  other = (await register("CUSTOMER")).token;
await get("auth/me", c);
await patch("users/me", c, { name: "QA Customer" });
await patch("users/me", c, { role: "ADMIN" }, 400);
await get("admin/users", c, 403);
await get("admin/users", admin);
const userPath = "admin/users/" + customer.id;
await patch(userPath, admin, { status: "BANNED" });
await get("auth/me", c, 403);
await patch(userPath, admin, { status: "ACTIVE" });
const type = "Plumbing " + unique;
const category = await post("admin/categories", admin, { name: type }, 201);
await patch("admin/categories/" + category.id, admin, {
  description: "Household repairs",
});
await get("admin/categories", admin);
await get("categories");
const tech = await put("technician/profile", t, {
  location: "Dhaka",
  skills: ["Pipes"],
  experience: 4,
});
await get("technician/profile", t);
const service = await post(
  "technician/services",
  t,
  {
    title: "Fix pipe",
    categoryId: category.id,
    price: 500,
    description: "Pipe repair",
  },
  201,
);
await patch("technician/services/" + service.id, t, { price: 550 });
await get("technician/services", t);
const query =
  "?location=Dhaka&type=" +
  encodeURIComponent(type) +
  "&minPrice=500&maxPrice=600&rating=0&q=pipe";
for (const route of ["services", "technicians"])
  assert.equal((await get(route + query)).length, 1);
await get("technicians/" + tech.id);
await get("services?rating=9", null, 400);
const date = (n) => new Date(Date.now() + n * 3600000).toISOString();
const range = { startTime: date(24), endTime: date(25) };
const slot = await put("technician/availability", t, range, 201);
await put("technician/availability", t, range, 409);
await get("technician/availability", t);
const data = {
  availabilitySlotId: slot.id,
  serviceId: service.id,
  address: "Dhaka",
};
const book = () => post("bookings", c, data, 201);
// A single slot can be claimed once even when requests race.
const parallel = await Promise.all(
  [1, 2].map(() =>
    fetch(prefix + "/bookings", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + c,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }),
  ),
);
assert.deepEqual(parallel.map((r) => r.status).sort(), [201, 409]);
const first = (await parallel.find((r) => r.status === 201).json()).data;
assert.ok((await parallel.find((r) => r.status === 409).json()).errorDetails);
count += 2;
await post("bookings", t, data, 403);
await post("bookings", c, { ...data, totalAmount: 1 }, 400);
await get("bookings/invalid", c, 400);
await patch("bookings/" + first.id + "/cancel", other, {}, 404);
await post(
  "payments/confirm",
  c,
  { paymentId: unique, status: "COMPLETED" },
  400,
);
await post("payments/create", other, { bookingId: first.id }, 404);
await get("services?minPrice=500&maxPrice=10", null, 400);
await get("services?rating=-1", null, 400);
await post("reviews", other, { bookingId: first.id, rating: 5 }, 404);
await patch("admin/users/" + customer.id, c, { status: "BANNED" }, 403);
await put(
  "technician/availability",
  t,
  { startTime: date(-2), endTime: date(-1) },
  400,
);
await patch("technician/bookings/" + first.id, t, { status: "PAID" }, 400);
await get("auth/me", null, 401);
assert.equal(Number(first.totalAmount), 550);
await post("bookings", c, data, 409);
await get("bookings", c);
await get("bookings/" + first.id, c);
await get("bookings/" + first.id, other, 404);
await get("technician/bookings", t);
await get("admin/bookings", admin);
const transition = (b, status, n) =>
  patch("technician/bookings/" + b.id, t, { status }, n);
const cancel = (b, n) => patch("bookings/" + b.id + "/cancel", c, {}, n);
await transition(first, "COMPLETED", 409);
await transition(first, "DECLINED");
const racing = await book();
await patch("bookings/" + racing.id + "/cancel", c, { status: "PAID" }, 400);
const cancellations = await Promise.all(
  [1, 2].map(() =>
    fetch(prefix + "/bookings/" + racing.id + "/cancel", {
      method: "PATCH",
      headers: { Authorization: "Bearer " + c },
    }),
  ),
);
assert.deepEqual(cancellations.map((r) => r.status).sort(), [200, 409]);
for (const result of cancellations)
  assert.equal((await result.json()).success, result.ok);
count += 2;
const accepted = await book();
await transition(accepted, "ACCEPTED");
await cancel(accepted);
const b = await book();
const bookingId = b.id;
await post("payments/create", c, { bookingId }, 409);
await transition(b, "ACCEPTED");
await transition(b, "IN_PROGRESS", 409);
await post("reviews", c, { bookingId, rating: 5 }, 409);
await post("reviews", c, { bookingId, rating: 6 }, 400);
await post("payments/confirm", c, { paymentId: unique }, 404);
await get("payments", c);
await get("payments/" + unique, c, 404);
const key = process.env.STRIPE_SECRET_KEY;
if (!key?.startsWith("sk_test_")) {
  await post("payments/create", c, { bookingId }, 503);
  console.log(
    "SKIP Stripe success, decline, paid progression and completed review: no test credentials",
  );
} else {
  const stripe = new Stripe(key);
  const { payment } = await post("payments/create", c, { bookingId }, 201);
  assert.equal(payment.status, "PENDING");
  assert.equal(Number(payment.amount), 550);
  const paymentPath = "payments/" + payment.id;
  const bookingPath = "bookings/" + bookingId;
  const repeated = await post("payments/create", c, { bookingId }, 201);
  assert.equal(repeated.payment.id, payment.id);
  await get(paymentPath, other, 404);
  await post("payments/confirm", other, { paymentId: payment.id }, 404);
  const confirm = () => post("payments/confirm", c, { paymentId: payment.id });
  await assert.rejects(
    stripe.paymentIntents.confirm(payment.transactionId, {
      payment_method: "pm_card_chargeDeclined",
    }),
    (e) => e.type === "StripeCardError",
  );
  assert.equal((await confirm()).status, "FAILED");
  assert.equal((await get(bookingPath, c)).status, "ACCEPTED");
  assert.equal((await get(paymentPath, c)).status, "FAILED");
  await stripe.paymentIntents.confirm(payment.transactionId, {
    payment_method: "pm_card_visa",
  });
  for (let i = 0; i < 2; i++)
    assert.equal((await confirm()).status, "COMPLETED");
  assert.equal((await get(paymentPath, c)).status, "COMPLETED");
  assert.equal((await get(bookingPath, c)).status, "PAID");
  assert.equal(
    (await get("payments", c)).filter((p) => p.bookingId === bookingId).length,
    1,
  );
  await post("payments/create", c, { bookingId }, 409);
  await transition(b, "IN_PROGRESS");
  await cancel(b, 409);
  await transition(b, "COMPLETED");
  assert.equal((await get(bookingPath, c)).status, "COMPLETED");
  await post("reviews", c, { bookingId, rating: 5 }, 201);
  await post("reviews", c, { bookingId, rating: 5 }, 409);
  const profile = await get("technicians/" + tech.id);
  assert.equal(profile.rating, 5);
  assert.equal(profile.reviews.length, 1);
  const nextSlot = await put(
    "technician/availability",
    t,
    { startTime: date(48), endTime: date(49) },
    201,
  );
  const fresh = () =>
    post("bookings", c, { ...data, availabilitySlotId: nextSlot.id }, 201);
  const pending = await fresh();
  await transition(pending, "ACCEPTED");
  const open = await post("payments/create", c, { bookingId: pending.id }, 201);
  await cancel(pending);
  assert.equal(
    (await stripe.paymentIntents.retrieve(open.payment.transactionId)).status,
    "canceled",
  );
  const paid = await fresh();
  await transition(paid, "ACCEPTED");
  const second = await post("payments/create", c, { bookingId: paid.id }, 201);
  await stripe.paymentIntents.confirm(second.payment.transactionId, {
    payment_method: "pm_card_visa",
  });
  await post("payments/confirm", c, { paymentId: second.payment.id });
  await cancel(paid);
  assert.equal((await get("bookings/" + paid.id, c)).status, "CANCELLED");
  assert.equal(
    (await get("payments/" + second.payment.id, c)).status,
    "COMPLETED",
  );
}
console.log(count + " HTTP assertions passed");

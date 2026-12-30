// Run against a local build. All fixture data and API writes roll back together.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const bcrypt = require("bcryptjs");
const database = require("../dist/app/db");
const client = database.db;
const app = require("../dist/app").default;
const rollback = new Error("End of review test");
const scope = randomUUID();
const password = randomUUID();
async function run(tx) {
  // Bind this test process to one real PostgreSQL transaction.
  database.db = tx;
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const root = "http://127.0.0.1:" + server.address().port + "/api/v1";
    async function request(path, token, body, expected = 200) {
      const response = await fetch(root + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      assert.equal(
        response.status,
        expected,
        path + " returned " + result.message,
      );
      if (expected >= 400) assert.ok(result.errorDetails);
      return result.data;
    }
    const hash = await bcrypt.hash(password, 10);
    const user = async (name, role) =>
      tx.user.create({
        data: {
          name,
          role,
          email: name + scope + "@example.org",
          password: hash,
        },
      });
    const owner = await user("provider", "TECHNICIAN");
    const tech = await tx.technicianProfile.create({
      data: { userId: owner.id, skills: ["Repair"], location: "Dhaka" },
    });
    const category = await tx.category.create({ data: { name: scope } });
    const service = await tx.service.create({
      data: {
        title: scope,
        description: "Review fixture",
        categoryId: category.id,
        technicianId: tech.id,
        price: 500,
      },
    });
    // Historical jobs are isolated fixtures. No payment record or payment confirmation is created.
    const jobs = [];
    for (const index of [1, 2]) {
      const customer = await user("customer" + index, "CUSTOMER");
      const token = (
        await request("/auth/login", null, { email: customer.email, password })
      ).token;
      const start = Date.now() - index * 86400000;
      const slot = await tx.availabilitySlot.create({
        data: {
          technicianId: tech.id,
          startTime: new Date(start),
          endTime: new Date(start + 3600000),
          isAvailable: false,
        },
      });
      const booking = await tx.booking.create({
        data: {
          status: "COMPLETED",
          customerId: customer.id,
          technicianId: tech.id,
          serviceId: service.id,
          availabilitySlotId: slot.id,
          address: "Dhaka",
          totalAmount: service.price,
        },
      });
      jobs.push({ token, bookingId: booking.id });
    }
    const entry = {
      bookingId: jobs[0].bookingId,
      rating: 5,
      comment: "Great work",
    };
    await request("/reviews", jobs[1].token, entry, 404);
    for (const rating of [0, 6, 2.5])
      await request("/reviews", jobs[0].token, { ...entry, rating }, 400);
    await request("/reviews", jobs[0].token, entry, 201);
    await request(
      "/reviews",
      jobs[1].token,
      { bookingId: jobs[1].bookingId, rating: 3 },
      201,
    );
    const profile = await request("/technicians/" + tech.id);
    assert.equal(profile.rating, 4);
    assert.equal(profile.reviews.length, 2);
    assert.ok(profile.reviews.some((r) => r.comment === "Great work"));
    for (const resource of ["services", "technicians"]) {
      assert.equal(
        (await request("/" + resource + "?type=" + scope + "&rating=4")).length,
        1,
      );
      assert.equal(
        (await request("/" + resource + "?type=" + scope + "&rating=4.5"))
          .length,
        0,
      );
    }
    // A duplicate causes PostgreSQL to abort the transaction, so test it last.
    await request("/reviews", jobs[0].token, entry, 409);
    throw rollback;
  } finally {
    database.db = client;
    server.closeAllConnections();
    server.close();
  }
}
async function main() {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  try {
    await client.$transaction(run, { timeout: 30000 });
  } catch (e) {
    if (e !== rollback) throw e;
  }
  assert.equal(await client.category.count({ where: { name: scope } }), 0);
  console.log(
    "PASS review creation, ownership, validation, duplicate rejection, public ratings, filters and rollback",
  );
}
main()
  .catch((e) => {
    console.error(
      e.name,
      e.code || "Review fixture failed",
      e.stack?.split("\n").find((s) => s.includes("reviews.cjs")),
    );
    process.exitCode = 1;
  })
  .finally(() => client.$disconnect());

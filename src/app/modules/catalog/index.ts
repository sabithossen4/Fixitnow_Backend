import { Router } from "express";
import { db } from "../../db";
import { z, id, name, description, check, ok } from "../../http";
import { guard } from "../auth/guard";
const api = Router();
const include = {
  user: { select: { name: true, image: true } },
  reviews: { select: { rating: true, comment: true, createdAt: true } },
};
function rated<T extends { reviews: { rating: number }[] }>(tech: T) {
  return {
    ...tech,
    rating:
      tech.reviews.reduce((s, r) => s + r.rating, 0) /
      (tech.reviews.length || 1),
  };
}
const numericFilter = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d+)?$/, "Expected a decimal number")
  .transform(Number);
const active = { isActive: true, category: { isActive: true } };
const contains = (v?: string) =>
  v ? { contains: v, mode: "insensitive" as const } : undefined;
for (const resource of ["services", "technicians"]) {
  api.get("/" + resource, async (req, res) => {
    const price = numericFilter
      .pipe(z.number().nonnegative().max(9999999999))
      .optional();
    const { type, location, minPrice, maxPrice, rating, q } = z
      .strictObject({
        type: name.optional(),
        location: name.optional(),
        minPrice: price,
        maxPrice: price,
        rating: numericFilter.pipe(z.number().min(0).max(5)).default(0),
        q: name.optional(),
      })
      .parse(req.query);
    check(
      (minPrice ?? 0) <= (maxPrice ?? Infinity),
      400,
      "Invalid price range",
    );
    const where = {
      ...active,
      category: { isActive: true, name: contains(type) },
      price: { gte: minPrice, lte: maxPrice },
      OR: q
        ? [
            { title: contains(q) },
            { category: { name: contains(q) } },
            { technician: { user: { name: contains(q) } } },
          ]
        : undefined,
    };
    const rows = await db.technicianProfile.findMany({
      where: {
        user: { status: "ACTIVE" },
        location: contains(location),
        services: { some: where },
      },
      include: {
        ...include,
        availabilitySlots: {
          where: { isAvailable: true, startTime: { gt: new Date() } },
        },
        services: { where },
      },
    });
    const matches = rows.map(rated).filter((t) => t.rating >= rating);
    ok(
      res,
      resource === "technicians"
        ? matches
        : matches.flatMap(({ services, ...technician }) =>
            services.map((s) => ({ ...s, technician })),
          ),
    );
  });
}
api.get("/technicians/:id", async (req, res) => {
  const profile = await db.technicianProfile.findUniqueOrThrow({
    where: { id: id.parse(req.params.id), user: { status: "ACTIVE" } },
    include: {
      ...include,
      availabilitySlots: {
        where: { isAvailable: true, startTime: { gt: new Date() } },
      },
      services: { where: active },
    },
  });
  ok(res, rated(profile));
});
export default api;

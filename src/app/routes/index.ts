import { Router } from "express";
import authRouter from "../modules/auth";
import adminRouter from "../modules/admin";
import categoryRouter from "../modules/category";
import technicianRouter from "../modules/technician";
import serviceRouter from "../modules/service";
import availabilityRouter from "../modules/availability";
import catalogRouter from "../modules/catalog";
import bookingRouter from "../modules/booking";
import transitionsRouter from "../modules/transitions";
import reviewRouter from "../modules/review";
import paymentRouter from "../modules/payment";
import { db } from "../db";
const router = Router();
router.get("/health", async (req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({
    success: true,
    message: "FixItNow API is healthy",
    data: { status: "UP", timestamp: new Date().toISOString() },
  });
});
router.use(authRouter);
router.use(adminRouter);
router.use(categoryRouter);
router.use(technicianRouter);
router.use(serviceRouter);
router.use(availabilityRouter);
router.use(catalogRouter);
router.use(bookingRouter);
router.use(transitionsRouter);
router.use(reviewRouter);
router.use(paymentRouter);
export default router;

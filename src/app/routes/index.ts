import { Router } from "express";

const router = Router();

router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "FixItNow API is healthy",
    data: {
      status: "UP",
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
import authRouter from "../modules/auth";
router.use(authRouter);
import adminRouter from "../modules/admin";
router.use(adminRouter);

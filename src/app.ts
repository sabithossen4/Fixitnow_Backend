import express, { Application, Request, Response } from "express";

import { handleError } from "./app/http";
import cors from "cors";
import helmet from "helmet";
import router from "./app/routes";

const app: Application = express();

// Security middleware
app.use(helmet());

// CORS middleware
app.use(cors());

// JSON request parser
app.use(express.json());

// URL-encoded request parser
app.use(express.urlencoded({ extended: true }));

// API routes
app.use("/api/v1", router);

// Root route
app.get("/", (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Welcome to FixItNow Backend API",
    data: {
      version: "1.0.0",
    },
  });
});

// Not found route
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    errorDetails: {
      path: req.path,
      method: req.method,
    },
  });
});

app.use(handleError);
export default app;

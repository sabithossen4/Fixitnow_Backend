import { ErrorRequestHandler, Response } from "express";
import { z } from "zod";
export { z };
// PostgreSQL text fields cannot store zero bytes, including in search filters.
const textInput = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes("\0"), "Null characters are not allowed");
export const id = z.uuid(),
  name = textInput.max(120),
  description = textInput.max(2000);
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function check(
  condition: unknown,
  status: number,
  message: string,
): asserts condition {
  if (!condition) throw new Problem(status, message);
}
export function ok(res: Response, data: unknown, status = 200) {
  res.status(status).json({
    success: true,
    message: status === 201 ? "Created" : "Success",
    data,
  });
}
export const handleError: ErrorRequestHandler = (err, req, res, next) => {
  let status = 500,
    message = "Internal server error",
    errorDetails: unknown = {};
  if (err instanceof Problem) {
    status = err.status;
    message = err.message;
  } else if (err instanceof z.ZodError) {
    status = 400;
    message = "Invalid input";
    errorDetails = err.issues.map(({ path, message }) => ({ path, message }));
  } else if (err.code === "P2025") {
    status = 404;
    message = "Record not found";
  } else if (
    ["P2002", "P2003", "P2004", "P2034"].includes(err.code) ||
    err.meta?.driverAdapterError?.cause?.originalCode === "23P01"
  ) {
    status = 409;
    message = "Record conflict";
  } else if (err.status === 415) {
    status = 415;
    message = "Unsupported request encoding";
  } else if (err.status === 413) {
    status = 413;
    message = "Payload too large";
  } else if (err.status === 400 || err instanceof URIError) {
    status = 400;
    message = "Malformed request";
  }
  res.status(status).json({ success: false, message, errorDetails });
};

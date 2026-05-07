import { type Request, type Response, type NextFunction } from "express";
import { logger } from "../lib/logger";

/**
 * Global Error Handler Middleware
 * Catches all unhandled errors from routes and returns a consistent JSON 500 response.
 * Register this LAST in app.ts (after all routes).
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction
): void {
  logger.error({ err, url: req.url, method: req.method }, "Unhandled error");

  // Zod validation errors
  if (err.name === "ZodError") {
    res.status(400).json({ error: "Dữ liệu không hợp lệ", details: (err as any).errors });
    return;
  }

  res.status(500).json({
    error: "Đã xảy ra lỗi máy chủ nội bộ. Vui lòng thử lại sau.",
  });
}

import type { ErrorRequestHandler } from "express";
import { HttpError } from "../utils/http-error.js";

function isMalformedJsonError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("type" in error)) {
    return false;
  }
  return error.type === "entity.parse.failed";
}

export const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    response.status(error.statusCode).json({
      status: "error",
      message: error.message,
    });
    return;
  }

  if (isMalformedJsonError(error)) {
    response.status(400).json({
      status: "error",
      message: "Request body must contain valid JSON.",
    });
    return;
  }

  console.error("Unhandled API request error");
  response.status(500).json({
    status: "error",
    message: "An unexpected error occurred.",
  });
};

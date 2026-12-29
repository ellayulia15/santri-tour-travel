import type { Request, Response } from "express";

export function getHealth(_request: Request, response: Response): void {
  response.status(200).json({
    status: "success",
    message: "Santri Tour & Travel API is running",
  });
}

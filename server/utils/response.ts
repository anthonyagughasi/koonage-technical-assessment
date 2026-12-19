import type { Response } from 'express';

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  message: string,
  data: T
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

export function sendError(
  res: Response,
  statusCode: number,
  message: string,
  errors: ApiErrorDetail[] = []
) {
  return res.status(statusCode).json({
    success: false,
    message,
    errors,
  });
}

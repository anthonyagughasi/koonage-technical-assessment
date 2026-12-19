import type { Request, Response } from 'express';
import { getAdminDashboard, getCustomerDashboard } from '../services/dashboardService';
import { sendSuccess } from '../utils/response';

export function adminDashboard(_req: Request, res: Response) {
  const data = getAdminDashboard();
  sendSuccess(res, 200, 'Administrator dashboard metrics retrieved.', data);
}

export function customerDashboard(req: Request, res: Response) {
  const data = getCustomerDashboard(req.user!.id);
  sendSuccess(res, 200, 'Customer dashboard metrics retrieved.', data);
}

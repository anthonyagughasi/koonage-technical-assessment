import type { Request, Response } from 'express';
import {
  listAdmins,
  listCustomers,
  updateCustomerActiveState,
} from '../services/userService';
import { sendSuccess } from '../utils/response';

export function getAdmins(_req: Request, res: Response) {
  const items = listAdmins();
  sendSuccess(res, 200, 'Administrators retrieved successfully.', items);
}

export function getCustomers(req: Request, res: Response) {
  const search = typeof req.query.search === 'string' ? req.query.search : '';
  const items = listCustomers(search);
  sendSuccess(res, 200, 'Customers retrieved successfully.', items);
}

export function setCustomerStatus(req: Request, res: Response) {
  const updated = updateCustomerActiveState(String(req.params.id), req.body.is_active);
  sendSuccess(res, 200, 'Customer status updated successfully.', updated);
}

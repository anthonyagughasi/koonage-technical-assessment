import type { Request, Response } from 'express';
import {
  assignServiceRequest,
  changeServiceRequestPriority,
  changeServiceRequestStatus,
  createServiceRequest,
  deleteServiceRequest,
  getRequestHistory,
  getServiceRequestById,
  listServiceRequests,
  updateServiceRequest,
} from '../services/requestService';
import { sendSuccess } from '../utils/response';

export function create(req: Request, res: Response) {
  const created = createServiceRequest(req.user!, req.body);
  sendSuccess(res, 201, 'Service request created successfully.', created);
}

export function list(req: Request, res: Response) {
  const result = listServiceRequests(req.user!, req.query as Record<string, never>);
  sendSuccess(res, 200, 'Service requests retrieved successfully.', result);
}

export function getById(req: Request, res: Response) {
  const request = getServiceRequestById(String(req.params.id), req.user!);
  sendSuccess(res, 200, 'Service request retrieved successfully.', request);
}

export function update(req: Request, res: Response) {
  const updated = updateServiceRequest(String(req.params.id), req.user!, req.body);
  sendSuccess(res, 200, 'Service request updated successfully.', updated);
}

export function remove(req: Request, res: Response) {
  deleteServiceRequest(String(req.params.id), req.user!);
  res.status(204).send();
}

export function assign(req: Request, res: Response) {
  const updated = assignServiceRequest(
    String(req.params.id),
    req.user!,
    req.body.assigned_admin_id,
    req.body.comment || ''
  );
  sendSuccess(res, 200, 'Assignment updated successfully.', updated);
}

export function updateStatus(req: Request, res: Response) {
  const updated = changeServiceRequestStatus(
    String(req.params.id),
    req.user!,
    req.body
  );
  sendSuccess(res, 200, 'Status updated successfully.', updated);
}

export function updatePriority(req: Request, res: Response) {
  const updated = changeServiceRequestPriority(
    String(req.params.id),
    req.user!,
    req.body
  );
  sendSuccess(res, 200, 'Priority updated successfully.', updated);
}

export function history(req: Request, res: Response) {
  const items = getRequestHistory(String(req.params.id), req.user!);
  sendSuccess(res, 200, 'Request history retrieved successfully.', items);
}

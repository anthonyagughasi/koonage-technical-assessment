import type { Request, Response } from 'express';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';
import { sendSuccess } from '../utils/response';

export function list(req: Request, res: Response) {
  const result = listNotifications(req.user!.id);
  sendSuccess(res, 200, 'Notifications retrieved successfully.', result);
}

export function markRead(req: Request, res: Response) {
  const updated = markNotificationRead(String(req.params.id), req.user!.id);
  sendSuccess(res, 200, 'Notification marked as read.', updated);
}

export function markAllRead(req: Request, res: Response) {
  markAllNotificationsRead(req.user!.id);
  sendSuccess(res, 200, 'All notifications marked as read.', {});
}

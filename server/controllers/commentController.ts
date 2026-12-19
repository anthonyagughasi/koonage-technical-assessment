import type { Request, Response } from 'express';
import { createComment, listComments } from '../services/commentService';
import { sendSuccess } from '../utils/response';

export function list(req: Request, res: Response) {
  const items = listComments(String(req.params.id), req.user!);
  sendSuccess(res, 200, 'Comments retrieved successfully.', items);
}

export function create(req: Request, res: Response) {
  const created = createComment(String(req.params.id), req.user!, req.body);
  sendSuccess(res, 201, 'Comment posted successfully.', created);
}

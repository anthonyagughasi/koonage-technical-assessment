import type { Request, Response } from 'express';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../services/categoryService';
import { sendSuccess } from '../utils/response';

export function list(req: Request, res: Response) {
  const includeInactive =
    req.user?.role === 'ADMINISTRATOR' && req.query.include_inactive === 'true';
  const items = listCategories({ includeInactive });
  sendSuccess(res, 200, 'Categories retrieved successfully.', items);
}

export function create(req: Request, res: Response) {
  const created = createCategory(req.body);
  sendSuccess(res, 201, 'Category created successfully.', created);
}

export function update(req: Request, res: Response) {
  const updated = updateCategory(String(req.params.id), req.body);
  sendSuccess(res, 200, 'Category updated successfully.', updated);
}

export function remove(req: Request, res: Response) {
  deleteCategory(String(req.params.id));
  res.status(204).send();
}

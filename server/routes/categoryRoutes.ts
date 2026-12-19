import { Router } from 'express';
import * as categoryController from '../controllers/categoryController';
import { authenticate, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import { createCategorySchema, updateCategorySchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', asyncHandler(categoryController.list));
router.post(
  '/',
  requireRole('ADMINISTRATOR'),
  validateBody(createCategorySchema),
  asyncHandler(categoryController.create)
);
router.patch(
  '/:id',
  requireRole('ADMINISTRATOR'),
  validateBody(updateCategorySchema),
  asyncHandler(categoryController.update)
);
router.delete(
  '/:id',
  requireRole('ADMINISTRATOR'),
  asyncHandler(categoryController.remove)
);

export default router;

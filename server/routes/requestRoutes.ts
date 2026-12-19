import { Router } from 'express';
import * as requestController from '../controllers/requestController';
import * as commentController from '../controllers/commentController';
import { authenticate, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validateBody, validateQuery } from '../middleware/validate';
import {
  assignRequestSchema,
  createCommentSchema,
  createRequestSchema,
  listRequestsQuerySchema,
  updatePrioritySchema,
  updateRequestSchema,
  updateStatusSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  validateBody(createRequestSchema),
  asyncHandler(requestController.create)
);
router.get(
  '/',
  validateQuery(listRequestsQuerySchema),
  asyncHandler(requestController.list)
);
router.get('/:id', asyncHandler(requestController.getById));
router.patch(
  '/:id',
  validateBody(updateRequestSchema),
  asyncHandler(requestController.update)
);
router.delete('/:id', asyncHandler(requestController.remove));

// Administrative request operations
router.patch(
  '/:id/assign',
  requireRole('ADMINISTRATOR'),
  validateBody(assignRequestSchema),
  asyncHandler(requestController.assign)
);
router.patch(
  '/:id/status',
  requireRole('ADMINISTRATOR'),
  validateBody(updateStatusSchema),
  asyncHandler(requestController.updateStatus)
);
router.patch(
  '/:id/priority',
  requireRole('ADMINISTRATOR'),
  validateBody(updatePrioritySchema),
  asyncHandler(requestController.updatePriority)
);

// History & comments
router.get('/:id/history', asyncHandler(requestController.history));
router.get('/:id/comments', asyncHandler(commentController.list));
router.post(
  '/:id/comments',
  validateBody(createCommentSchema),
  asyncHandler(commentController.create)
);

export default router;

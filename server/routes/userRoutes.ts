import { Router } from 'express';
import * as userController from '../controllers/userController';
import { authenticate, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validateBody } from '../middleware/validate';
import { updateCustomerStatusSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate, requireRole('ADMINISTRATOR'));

router.get('/admins', asyncHandler(userController.getAdmins));
router.get('/customers', asyncHandler(userController.getCustomers));
router.patch(
  '/customers/:id/status',
  validateBody(updateCustomerStatusSchema),
  asyncHandler(userController.setCustomerStatus)
);

export default router;

import { Router } from 'express';
import * as dashboardController from '../controllers/dashboardController';
import { authenticate, requireRole } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(authenticate);

router.get(
  '/admin',
  requireRole('ADMINISTRATOR'),
  asyncHandler(dashboardController.adminDashboard)
);
router.get('/customer', asyncHandler(dashboardController.customerDashboard));

export default router;

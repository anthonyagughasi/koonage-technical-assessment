import { Router } from 'express';
import authRoutes from './authRoutes';
import requestRoutes from './requestRoutes';
import categoryRoutes from './categoryRoutes';
import dashboardRoutes from './dashboardRoutes';
import notificationRoutes from './notificationRoutes';
import userRoutes from './userRoutes';
import { sendSuccess } from '../utils/response';

const router = Router();

router.get('/health', (_req, res) => {
  sendSuccess(res, 200, 'Koonage ServiceDesk API is operational.', {
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/requests', requestRoutes);
router.use('/categories', categoryRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationRoutes);
router.use('/users', userRoutes);

export default router;

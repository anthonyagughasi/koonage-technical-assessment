import type { Request, Response } from 'express';
import {
  changePassword,
  createDemoSession,
  loginUser,
  logoutSession,
  registerCustomer,
  requestPasswordReset,
  resetPasswordWithToken,
  updateProfile,
} from '../services/authService';
import { AppError } from '../middleware/errorHandler';
import { clearSessionCookie, setSessionCookie } from '../middleware/auth';
import { sendSuccess } from '../utils/response';

export function register(req: Request, res: Response) {
  const userAgent = String(req.headers['user-agent'] || '');
  const { user, token, expiresAt } = registerCustomer(req.body, userAgent);
  setSessionCookie(req, res, token, expiresAt);
  sendSuccess(res, 201, 'Account created successfully.', {
    user,
    token,
    expires_at: expiresAt.toISOString(),
  });
}

export function login(req: Request, res: Response) {
  const userAgent = String(req.headers['user-agent'] || '');
  const { user, token, expiresAt } = loginUser(req.body, userAgent);
  setSessionCookie(req, res, token, expiresAt);
  sendSuccess(res, 200, 'Signed in successfully.', {
    user,
    token,
    expires_at: expiresAt.toISOString(),
  });
}

export function demoLogin(req: Request, res: Response) {
  const { user, token, expiresAt } = createDemoSession(req.body.role);
  setSessionCookie(req, res, token, expiresAt);
  sendSuccess(res, 200, 'Demo workspace ready.', {
    user,
    token,
    is_demo: true,
    expires_at: expiresAt.toISOString(),
  });
}

export function logout(req: Request, res: Response) {
  logoutSession(req.sessionTokenHash);
  clearSessionCookie(req, res);
  sendSuccess(res, 200, 'Signed out successfully.', {});
}

export function me(req: Request, res: Response) {
  sendSuccess(res, 200, 'Profile retrieved successfully.', {
    user: req.user,
    is_demo: Boolean(req.isDemo),
  });
}

export function updateMe(req: Request, res: Response) {
  const user = updateProfile(req.user!.id, req.body);
  sendSuccess(res, 200, 'Profile updated successfully.', { user });
}

export function updateMyPassword(req: Request, res: Response) {
  if (req.isDemo) {
    throw new AppError(403, 'Password changes are disabled in demo mode.');
  }
  changePassword(
    req.user!.id,
    req.body.current_password,
    req.body.new_password,
    req.sessionTokenHash
  );
  sendSuccess(res, 200, 'Password updated successfully.', {});
}

export function forgotPassword(req: Request, res: Response) {
  const result = requestPasswordReset(req.body.email);
  sendSuccess(res, 200, result.message, {
    reset_token_preview: result.reset_token_preview,
  });
}

export function resetPassword(req: Request, res: Response) {
  resetPasswordWithToken(req.body.token, req.body.password);
  clearSessionCookie(req, res);
  sendSuccess(res, 200, 'Password has been reset. You may now sign in.', {});
}

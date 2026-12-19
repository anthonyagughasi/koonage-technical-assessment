import { z } from 'zod';
import {
  COMMENT_VISIBILITIES,
  REQUEST_PRIORITIES,
  REQUEST_STATUSES,
} from '../utils/statusTransitions';

export const registerSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100, 'Full name must be 100 characters or fewer.'),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .max(160, 'Email must be 160 characters or fewer.')
    .transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be 128 characters or fewer.')
    .regex(/[A-Za-z]/, 'Password must include at least one letter.')
    .regex(/[0-9]/, 'Password must include at least one number.'),
  company: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required.'),
});

export const demoLoginSchema = z.object({
  role: z.enum(['CUSTOMER', 'ADMINISTRATOR']).default('ADMINISTRATOR'),
});

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .transform((v) => v.toLowerCase()),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Invalid password reset token.'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long.')
    .max(128, 'Password must be 128 characters or fewer.')
    .regex(/[A-Za-z]/, 'Password must include at least one letter.')
    .regex(/[0-9]/, 'Password must include at least one number.'),
});

export const updateProfileSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters.')
    .max(100)
    .optional(),
  company: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Current password is required.'),
  new_password: z
    .string()
    .min(8, 'New password must be at least 8 characters long.')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include at least one letter.')
    .regex(/[0-9]/, 'Password must include at least one number.'),
});

export const createRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, 'Title must be at least 4 characters.')
    .max(160, 'Title must be 160 characters or fewer.'),
  description: z
    .string()
    .trim()
    .min(10, 'Please provide at least 10 characters describing the request.')
    .max(4000, 'Description must be 4000 characters or fewer.'),
  category_id: z.string().trim().min(1, 'Please select a category.'),
  priority: z.enum(REQUEST_PRIORITIES).default('MEDIUM'),
});

export const updateRequestSchema = z.object({
  title: z.string().trim().min(4).max(160).optional(),
  description: z.string().trim().min(10).max(4000).optional(),
  category_id: z.string().trim().min(1).optional(),
  priority: z.enum(REQUEST_PRIORITIES).optional(),
});

export const assignRequestSchema = z.object({
  assigned_admin_id: z.string().trim().nullable(),
  comment: z.string().trim().max(500).optional().default(''),
});

export const updateStatusSchema = z.object({
  status: z.enum(REQUEST_STATUSES),
  comment: z.string().trim().max(1000).optional().default(''),
  reopen: z.boolean().optional().default(false),
});

export const updatePrioritySchema = z.object({
  priority: z.enum(REQUEST_PRIORITIES),
  comment: z.string().trim().max(500).optional().default(''),
});

export const createCommentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Comment cannot be empty.')
    .max(3000, 'Comment must be 3000 characters or fewer.'),
  visibility: z.enum(COMMENT_VISIBILITIES).optional().default('PUBLIC'),
});

export const listRequestsQuerySchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  status: z.enum(REQUEST_STATUSES).optional(),
  priority: z.enum(REQUEST_PRIORITIES).optional(),
  category_id: z.string().trim().optional(),
  assigned_admin_id: z.string().trim().optional(),
  unassigned: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  date_from: z.string().trim().optional(),
  date_to: z.string().trim().optional(),
  sort_by: z
    .enum(['created_at', 'updated_at', 'priority', 'status', 'request_number', 'title'])
    .optional()
    .default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  page_size: z.coerce.number().int().min(1).max(100).optional().default(10),
});

export const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Category name must be at least 2 characters.')
    .max(80, 'Category name must be 80 characters or fewer.'),
  description: z.string().trim().max(300).optional().default(''),
  is_active: z.boolean().optional().default(true),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  is_active: z.boolean().optional(),
});

export const updateCustomerStatusSchema = z.object({
  is_active: z.boolean(),
});

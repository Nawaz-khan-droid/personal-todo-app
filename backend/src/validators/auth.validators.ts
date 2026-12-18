import { z } from 'zod';

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name cannot exceed 80 characters'),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Provide a valid email address')
      .max(254, 'Email cannot exceed 254 characters'),
    password: z
      .string()
      .regex(
        PASSWORD_RULE,
        'Password must be 8-128 characters and include at least one letter and one number'
      ),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Provide a valid email address')
      .max(254),
    password: z.string().min(1, 'Password is required').max(128),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

import { z } from 'zod';

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name cannot exceed 80 characters')
      .optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Provide a valid email address')
      .max(254)
      .optional(),
    version: z.number().int().min(1, 'Valid profile version is required'),
  })
  .strict()
  .refine((data) => data.name !== undefined || data.email !== undefined, {
    message: 'Provide at least one profile field to update',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: z
      .string()
      .regex(
        PASSWORD_RULE,
        'New password must be 8-128 characters and include at least one letter and one number'
      ),
  })
  .strict();

export const deleteProfileSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required to delete your account').max(128),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteProfileInput = z.infer<typeof deleteProfileSchema>;

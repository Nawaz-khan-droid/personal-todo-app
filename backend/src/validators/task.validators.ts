import { z } from 'zod';
import { PRIORITY_VALUES, STATUS_VALUES } from '../models/Task.ts';

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;
const MAX_CALENDAR_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;

const optionalDateBoundSchema = z
  .string()
  .trim()
  .min(1)
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Please enter a valid date bound')
  .transform((val) => new Date(val));

const optionalDueAtSchema = z
  .union([
    z
      .string()
      .trim()
      .min(1)
      .refine((val) => !Number.isNaN(Date.parse(val)), 'Please enter a valid date and time')
      .transform((val) => new Date(val)),
    z.null(),
  ])
  .optional();

const tagsArraySchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, 'Tag cannot be empty')
      .max(24, 'Tag cannot exceed 24 characters')
  )
  .max(5, 'Maximum 5 tags allowed per task')
  .transform((arr) => {
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const raw of arr) {
      const clean = raw.toLowerCase();
      if (!seen.has(clean)) {
        seen.add(clean);
        normalized.push(clean);
      }
    }
    return normalized;
  });

const subtaskItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    title: z
      .string()
      .trim()
      .min(1, 'Checklist item cannot be empty')
      .max(160, 'Checklist item cannot exceed 160 characters'),
    completed: z.boolean(),
  })
  .strict();

const subtasksArraySchema = z
  .array(subtaskItemSchema)
  .max(20, 'Maximum 20 checklist items allowed per task');

export const taskIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_RE, 'Invalid task ID format'),
  })
  .strict();

export const createTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Task title is required')
      .max(160, 'Task title cannot exceed 160 characters'),
    description: z
      .string()
      .trim()
      .max(2000, 'Notes cannot exceed 2000 characters')
      .optional()
      .default(''),
    priority: z.enum(PRIORITY_VALUES).optional().default('medium'),
    dueAt: optionalDueAtSchema.default(null),
    isAllDay: z.boolean().optional().default(false),
    tags: tagsArraySchema.optional().default([]),
    subtasks: subtasksArraySchema.optional().default([]),
  })
  .strict()
  .transform((data) => ({
    ...data,
    isAllDay: data.dueAt !== null ? data.isAllDay : false,
  }));

export const updateTaskSchema = z
  .object({
    version: z.number().int().min(1, 'Task version is required'),
    title: z
      .string()
      .trim()
      .min(1, 'Task title cannot be empty')
      .max(160, 'Task title cannot exceed 160 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(2000, 'Notes cannot exceed 2000 characters')
      .optional(),
    priority: z.enum(PRIORITY_VALUES).optional(),
    status: z.enum(STATUS_VALUES).optional(),
    dueAt: optionalDueAtSchema,
    isAllDay: z.boolean().optional(),
    tags: tagsArraySchema.optional(),
    subtasks: subtasksArraySchema.optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.priority !== undefined ||
      data.status !== undefined ||
      data.dueAt !== undefined ||
      data.isAllDay !== undefined ||
      data.tags !== undefined ||
      data.subtasks !== undefined,
    { message: 'Provide at least one task field to update' }
  );

export const toggleTaskSchema = z
  .object({
    version: z.number().int().min(1, 'Task version is required'),
  })
  .strict();

export const taskSummaryQuerySchema = z
  .object({
    tzOffsetMinutes: z.coerce.number().int().min(-840).max(840).optional().default(0),
  })
  .strict();

export const listTasksQuerySchema = z
  .object({
    view: z
      .enum(['all', 'today', 'pending', 'completed', 'overdue', 'upcoming', 'calendar'])
      .optional()
      .default('all'),
    priority: z.enum(['all', ...PRIORITY_VALUES]).optional().default('all'),
    tag: z.string().trim().toLowerCase().max(24).optional().default(''),
    search: z.string().trim().max(100, 'Search query too long').optional().default(''),
    sort: z.enum(['dueAt', 'priority', 'createdAt']).optional().default('priority'),
    order: z.enum(['asc', 'desc']).optional(),
    from: optionalDateBoundSchema.optional(),
    to: optionalDateBoundSchema.optional(),
    tzOffsetMinutes: z.coerce.number().int().min(-840).max(840).optional().default(0),
    page: z.coerce.number().int().min(1).max(1000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasFrom = data.from !== undefined;
    const hasTo = data.to !== undefined;

    if (hasFrom !== hasTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasFrom ? 'to' : 'from'],
        message: 'Both from and to dates are required when filtering by date range',
      });
      return;
    }

    if (data.from && data.to) {
      const span = data.to.getTime() - data.from.getTime();
      if (span < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['to'],
          message: 'End date must be on or after start date',
        });
      } else if (span > MAX_CALENDAR_WINDOW_MS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['to'],
          message: 'Date range cannot exceed 45 days',
        });
      }
    } else if (data.limit !== undefined && data.limit > 50) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['limit'],
        message: 'Limit cannot exceed 50 unless a bounded date range is specified',
      });
    }
  })
  .transform((data) => ({
    ...data,
    limit: data.limit ?? (data.from && data.to ? 200 : 20),
  }));

export type TaskIdParam = z.infer<typeof taskIdParamSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type ToggleTaskInput = z.infer<typeof toggleTaskSchema>;
export type TaskSummaryQuery = z.infer<typeof taskSummaryQuerySchema>;
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

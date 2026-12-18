import express from 'express';
import type { QueryFilter, SortOrder, UpdateWithAggregationPipeline } from 'mongoose';
import { getAuth, requireAuth } from '../middleware/auth.ts';
import { validate } from '../middleware/validate.ts';
import {
  PRIORITY_RANK,
  Task,
  formatTaskDTO,
  type ISubtask,
  type ITask,
  type PriorityRank,
  type TaskPriority,
  type TaskStatus,
} from '../models/Task.ts';
import { escapeRegex } from '../utils/crypto.ts';
import { AppError, asyncHandler } from '../utils/errors.ts';
import {
  createTaskSchema,
  listTasksQuerySchema,
  taskIdParamSchema,
  taskSummaryQuerySchema,
  toggleTaskSchema,
  updateTaskSchema,
  type CreateTaskInput,
  type ListTasksQuery,
  type TaskIdParam,
  type TaskSummaryQuery,
  type ToggleTaskInput,
  type UpdateTaskInput,
} from '../validators/task.validators.ts';

const router = express.Router();

router.use(requireAuth);

const TASK_PUBLIC_SELECT =
  'title description priority status dueAt isAllDay tags subtasks completedAt version createdAt updatedAt';

/**
 * Computes the UTC Date bounds [startOfToday, endOfToday] for the caller's device timezone offset
 * (Date.prototype.getTimezoneOffset() convention: UTC - local in minutes, e.g. IST = -330).
 */
function getLocalDayBounds(now: Date, tzOffsetMinutes: number): { startOfDay: Date; endOfDay: Date } {
  const offsetMs = tzOffsetMinutes * 60_000;
  const shifted = new Date(now.getTime() - offsetMs);
  shifted.setUTCHours(0, 0, 0, 0);
  const startOfDay = new Date(shifted.getTime() + offsetMs);
  const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000 - 1);
  return { startOfDay, endOfDay };
}

function buildSortSpec(
  sort: ListTasksQuery['sort'],
  order: ListTasksQuery['order']
): Record<string, SortOrder> {
  if (sort === 'priority') {
    const dir: SortOrder = order === 'asc' ? 1 : -1;
    return { priorityRank: dir, hasDueDate: -1, dueAt: 1, createdAt: -1 };
  }
  if (sort === 'createdAt') {
    return { createdAt: order === 'asc' ? 1 : -1 };
  }
  // Dated tasks sort by dueAt ahead of null-dueAt tasks using idx_tasks_user_status_due.
  return { hasDueDate: -1, dueAt: order === 'desc' ? -1 : 1, createdAt: -1 };
}

interface TaskSummaryAggregationRow {
  total: number;
  pending: number;
  completed: number;
  overdue: number;
  upcoming: number;
  undatedPending: number;
  dueTodayPending: number;
  completedToday: number;
}

interface TagAggregationRow {
  _id: string;
}

interface SummaryFacetResult {
  counts: TaskSummaryAggregationRow[];
  tags: TagAggregationRow[];
}

router.get(
  '/summary',
  validate({ query: taskSummaryQuerySchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { tzOffsetMinutes } = req.validated?.query as TaskSummaryQuery;
    const now = new Date();
    const { startOfDay, endOfDay } = getLocalDayBounds(now, tzOffsetMinutes);

    // Compute all overview bucket counts and distinct tags in one MongoDB $facet round-trip.
    const [facet] = await Task.aggregate<SummaryFacetResult>([
      { $match: { userId: auth.objectId } },
      {
        $facet: {
          counts: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                pending: {
                  $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
                },
                completed: {
                  $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
                },
                overdue: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$status', 'pending'] },
                          { $eq: ['$hasDueDate', true] },
                          { $lt: ['$dueAt', now] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                upcoming: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$status', 'pending'] },
                          { $eq: ['$hasDueDate', true] },
                          { $gte: ['$dueAt', now] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                undatedPending: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$status', 'pending'] },
                          { $eq: ['$hasDueDate', false] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                dueTodayPending: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$status', 'pending'] },
                          { $eq: ['$hasDueDate', true] },
                          { $gte: ['$dueAt', startOfDay] },
                          { $lte: ['$dueAt', endOfDay] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                completedToday: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $eq: ['$status', 'completed'] },
                          { $gte: ['$completedAt', startOfDay] },
                          { $lte: ['$completedAt', endOfDay] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          tags: [
            { $match: { 'tags.0': { $exists: true } } },
            { $unwind: '$tags' },
            { $group: { _id: '$tags' } },
            { $sort: { _id: 1 } },
            { $limit: 50 },
          ],
        },
      },
    ]);

    const summary = facet?.counts[0];
    const tagRows = facet?.tags ?? [];

    res.status(200).json({
      summary: {
        total: summary?.total ?? 0,
        pending: summary?.pending ?? 0,
        completed: summary?.completed ?? 0,
        overdue: summary?.overdue ?? 0,
        upcoming: summary?.upcoming ?? 0,
        undatedPending: summary?.undatedPending ?? 0,
        dueTodayPending: summary?.dueTodayPending ?? 0,
        completedToday: summary?.completedToday ?? 0,
        tags: tagRows.map((row) => row._id),
      },
    });
  })
);

router.get(
  '/',
  validate({ query: listTasksQuerySchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { view, priority, tag, search, sort, order, from, to, tzOffsetMinutes, page, limit } =
      req.validated?.query as ListTasksQuery;
    const now = new Date();
    const { startOfDay, endOfDay } = getLocalDayBounds(now, tzOffsetMinutes);
    const filter: QueryFilter<ITask> = { userId: auth.objectId };

    if (from && to) {
      filter.hasDueDate = true;
      filter.dueAt = { $gte: from, $lte: to };
      if (view === 'pending' || view === 'overdue') {
        filter.status = 'pending';
      } else if (view === 'completed') {
        filter.status = 'completed';
      } else {
        // Explicit $in on status lets MongoDB scan idx_tasks_user_status_due across the bounded window.
        filter.status = { $in: ['pending', 'completed'] };
      }
    } else if (view === 'calendar') {
      filter.status = { $in: ['pending', 'completed'] };
      filter.hasDueDate = true;
    } else if (view === 'pending') {
      filter.status = 'pending';
    } else if (view === 'completed') {
      filter.status = 'completed';
    } else if (view === 'overdue') {
      filter.status = 'pending';
      filter.hasDueDate = true;
      filter.dueAt = { $lt: now };
    } else if (view === 'upcoming') {
      filter.status = 'pending';
      filter.hasDueDate = true;
      filter.dueAt = { $gte: now };
    } else if (view === 'today') {
      // Today view returns pending overdue/due-today items plus items completed today.
      filter.$or = [
        { status: 'pending', hasDueDate: true, dueAt: { $lte: endOfDay } },
        { status: 'completed', completedAt: { $gte: startOfDay, $lte: endOfDay } },
      ];
    }

    if (priority !== 'all') {
      filter.priority = priority;
    }

    if (tag) {
      filter.tags = tag;
    }

    // Scoped by userId first; bounded paginated regex scan O(k) across this owner's tasks.
    if (search) {
      const pattern = new RegExp(escapeRegex(search), 'i');
      const searchCond = [{ title: pattern }, { description: pattern }, { tags: pattern }];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchCond }];
        delete filter.$or;
      } else {
        filter.$or = searchCond;
      }
    }

    const skip = (page - 1) * limit;
    const sortSpec = buildSortSpec(sort, order);

    const [docs, total] = await Promise.all([
      Task.find(filter)
        .select(TASK_PUBLIC_SELECT)
        .sort(sortSpec)
        .skip(skip)
        .limit(limit)
        .lean<ITask[]>(),
      Task.countDocuments(filter),
    ]);

    res.status(200).json({
      tasks: docs.map(formatTaskDTO),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

router.post(
  '/',
  validate({ body: createTaskSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { title, description, priority, dueAt, isAllDay, tags, subtasks } =
      req.validated?.body as CreateTaskInput;

    const task = await Task.create({
      userId: auth.objectId,
      title,
      description,
      priority,
      priorityRank: PRIORITY_RANK[priority],
      status: 'pending',
      dueAt,
      hasDueDate: dueAt !== null,
      isAllDay: dueAt !== null ? Boolean(isAllDay) : false,
      tags,
      subtasks,
      completedAt: null,
    });

    res.status(201).json({ task: task.toPublicJSON() });
  })
);

router.get(
  '/:id',
  validate({ params: taskIdParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { id } = req.validated?.params as TaskIdParam;

    const task = await Task.findOne({
      _id: id,
      userId: auth.objectId,
    })
      .select(TASK_PUBLIC_SELECT)
      .lean<ITask>();

    if (!task) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    res.status(200).json({ task: formatTaskDTO(task) });
  })
);

router.patch(
  '/:id',
  validate({ params: taskIdParamSchema, body: updateTaskSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { id } = req.validated?.params as TaskIdParam;
    const { version, title, description, priority, status, dueAt, isAllDay, tags, subtasks } =
      req.validated?.body as UpdateTaskInput;

    const updates: Partial<{
      title: string;
      description: string;
      priority: TaskPriority;
      priorityRank: PriorityRank;
      status: TaskStatus;
      completedAt: Date | null;
      dueAt: Date | null;
      hasDueDate: boolean;
      isAllDay: boolean;
      tags: string[];
      subtasks: ISubtask[];
    }> = {};

    if (title !== undefined) updates.title = title;
    if (description !== undefined) updates.description = description;
    if (priority !== undefined) {
      updates.priority = priority;
      updates.priorityRank = PRIORITY_RANK[priority];
    }
    if (dueAt !== undefined) {
      updates.dueAt = dueAt;
      updates.hasDueDate = dueAt !== null;
      if (dueAt === null) {
        updates.isAllDay = false;
      } else if (isAllDay !== undefined) {
        updates.isAllDay = isAllDay;
      }
    } else if (isAllDay !== undefined) {
      if (isAllDay) {
        const hasDue = await Task.exists({ _id: id, userId: auth.objectId, hasDueDate: true });
        if (!hasDue) {
          const owned = await Task.exists({ _id: id, userId: auth.objectId });
          if (!owned) throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
          throw new AppError(422, 'ALL_DAY_REQUIRES_DUE_DATE', 'All-day tasks require a due date');
        }
      }
      updates.isAllDay = isAllDay;
    }
    if (tags !== undefined) updates.tags = tags;
    if (subtasks !== undefined) updates.subtasks = subtasks;
    if (status !== undefined) {
      updates.status = status;
      updates.completedAt = status === 'completed' ? new Date() : null;
    }

    const updated = await Task.findOneAndUpdate(
      { _id: id, userId: auth.objectId, version },
      { $set: updates, $inc: { version: 1 } },
      { returnDocument: 'after', runValidators: true }
    ).lean<ITask>();

    if (!updated) {
      const owned = await Task.exists({ _id: id, userId: auth.objectId });
      if (owned) {
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'This task was updated in another tab or device. Reload to get the latest version.'
        );
      }
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    res.status(200).json({ task: formatTaskDTO(updated) });
  })
);

router.patch(
  '/:id/toggle',
  validate({ params: taskIdParamSchema, body: toggleTaskSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { id } = req.validated?.params as TaskIdParam;
    const { version } = req.validated?.body as ToggleTaskInput;

    const togglePipeline: UpdateWithAggregationPipeline = [
      {
        $set: {
          status: {
            $cond: [{ $eq: ['$status', 'pending'] }, 'completed', 'pending'],
          },
          completedAt: {
            $cond: [{ $eq: ['$status', 'pending'] }, '$$NOW', null],
          },
          version: { $add: ['$version', 1] },
        },
      },
    ];

    const updated = await Task.findOneAndUpdate(
      { _id: id, userId: auth.objectId, version },
      togglePipeline,
      { returnDocument: 'after', updatePipeline: true }
    ).lean<ITask>();

    if (!updated) {
      const owned = await Task.exists({ _id: id, userId: auth.objectId });
      if (owned) {
        throw new AppError(
          409,
          'VERSION_CONFLICT',
          'This task was updated in another tab or device. Reload to get the latest version.'
        );
      }
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    res.status(200).json({ task: formatTaskDTO(updated) });
  })
);

router.delete(
  '/:id',
  validate({ params: taskIdParamSchema }),
  asyncHandler(async (req, res) => {
    const auth = getAuth(req);
    const { id } = req.validated?.params as TaskIdParam;

    const deleted = await Task.findOneAndDelete({
      _id: id,
      userId: auth.objectId,
    }).lean<ITask>();

    if (!deleted) {
      throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    res.status(200).json({ deleted: true, id: String(deleted._id) });
  })
);

export default router;

import mongoose, { Schema, type Model, type Types } from 'mongoose';

export const PRIORITY_VALUES = ['none', 'low', 'medium', 'high'] as const;
export type TaskPriority = (typeof PRIORITY_VALUES)[number];

export const STATUS_VALUES = ['pending', 'completed'] as const;
export type TaskStatus = (typeof STATUS_VALUES)[number];

export const PRIORITY_RANK = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
} as const;
export type PriorityRank = (typeof PRIORITY_RANK)[TaskPriority];

export interface ISubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface ITask {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  description: string;
  priority: TaskPriority;
  priorityRank: PriorityRank;
  status: TaskStatus;
  dueAt: Date | null;
  hasDueDate: boolean;
  isAllDay: boolean;
  tags: string[];
  subtasks: ISubtask[];
  completedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskDTO {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueAt: Date | null;
  isAllDay: boolean;
  tags: string[];
  subtasks: ISubtask[];
  completedAt: Date | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITaskMethods {
  toPublicJSON(): TaskDTO;
}

export type TaskModel = Model<ITask, Record<string, never>, ITaskMethods>;

const subtaskSchema = new Schema<ISubtask>(
  {
    id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 64,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 160,
    },
    completed: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  { _id: false }
);

const taskSchema = new Schema<ITask, TaskModel, ITaskMethods>(
  {
    // Strict owner reference; immutable so task ownership can never be reassigned across accounts.
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 160,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    priority: {
      type: String,
      enum: PRIORITY_VALUES,
      default: 'medium',
      required: true,
    },
    // Numeric rank keeps high > medium > low > none index-sortable instead of alphabetical string order.
    priorityRank: {
      type: Number,
      enum: [0, 1, 2, 3],
      default: 2,
      required: true,
    },
    status: {
      type: String,
      enum: STATUS_VALUES,
      default: 'pending',
      required: true,
    },
    dueAt: {
      type: Date,
      default: null,
    },
    // Explicit boolean places dated tasks ahead of null dueAt tasks in { hasDueDate: -1, dueAt: 1 } sorts.
    hasDueDate: {
      type: Boolean,
      default: false,
      required: true,
    },
    // Marks tasks scheduled for an entire calendar day (anchored to 23:59:59.999 local time).
    isAllDay: {
      type: Boolean,
      default: false,
      required: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    subtasks: {
      type: [subtaskSchema],
      default: [],
    },
    completedAt: {
      type: Date,
      default: null,
    },
    // Explicit optimistic concurrency version checked atomically in findOneAndUpdate.
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Keep derived sort fields invariant whenever documents are created or saved.
taskSchema.pre('validate', function syncDerivedFields() {
  this.priorityRank = PRIORITY_RANK[this.priority] ?? PRIORITY_RANK.medium;
  this.hasDueDate = this.dueAt !== null && this.dueAt !== undefined;
  if (!this.hasDueDate) {
    this.isAllDay = false;
  }
});

// Compound indexes scoped by userId so overview buckets, tags, filters, and sorts avoid collection scans.
taskSchema.index(
  { userId: 1, status: 1, hasDueDate: -1, dueAt: 1 },
  { name: 'idx_tasks_user_status_due' }
);
taskSchema.index(
  { userId: 1, priority: 1, status: 1, hasDueDate: -1, dueAt: 1 },
  { name: 'idx_tasks_user_priority_status_due' }
);
taskSchema.index(
  { userId: 1, priorityRank: -1, hasDueDate: -1, dueAt: 1 },
  { name: 'idx_tasks_user_priorityRank_due' }
);
taskSchema.index({ userId: 1, tags: 1 }, { name: 'idx_tasks_user_tags' });
taskSchema.index({ userId: 1, createdAt: -1 }, { name: 'idx_tasks_user_created' });

/**
 * Formats a task document or lean object into a clean public API DTO.
 */
export function formatTaskDTO(doc: ITask): TaskDTO {
  return {
    id: String(doc._id),
    title: doc.title,
    description: doc.description ?? '',
    priority: doc.priority,
    status: doc.status,
    dueAt: doc.dueAt ?? null,
    isAllDay: Boolean(doc.isAllDay) && doc.dueAt !== null && doc.dueAt !== undefined,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    subtasks: Array.isArray(doc.subtasks)
      ? doc.subtasks.map((st) => ({
          id: st.id,
          title: st.title,
          completed: Boolean(st.completed),
        }))
      : [],
    completedAt: doc.completedAt ?? null,
    version: doc.version,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

taskSchema.methods.toPublicJSON = function toPublicJSON(): TaskDTO {
  return formatTaskDTO(this.toObject());
};

export const Task: TaskModel =
  (mongoose.models.Task as TaskModel | undefined) ||
  mongoose.model<ITask, TaskModel>('Task', taskSchema);

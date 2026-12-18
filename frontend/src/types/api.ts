export type TaskPriority = 'none' | 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'completed';
export type TaskView = 'all' | 'today' | 'upcoming' | 'calendar' | 'pending' | 'completed' | 'overdue';
export type TaskSort = 'dueAt' | 'priority' | 'createdAt';
export type SortOrder = 'asc' | 'desc';

export interface ValidationIssue {
  field: string;
  message: string;
}

export interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    requestId?: string | null;
    details?: ValidationIssue[];
  };
}

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionInfo {
  rememberMe: boolean;
  expiresAt?: string;
}

export interface AuthResponse {
  user: UserDTO;
  session: AuthSessionInfo;
}

export interface MeResponse {
  user: UserDTO;
  session: {
    rememberMe: boolean;
  };
}

export interface ProfileResponse {
  user: UserDTO;
}

export interface PasswordChangedResponse {
  passwordChanged: boolean;
  message: string;
}

export interface DeleteResponse {
  deleted: boolean;
  id?: string;
}

export interface SubtaskDTO {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskDTO {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueAt: string | null;
  isAllDay: boolean;
  tags: string[];
  subtasks: SubtaskDTO[];
  completedAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSummary {
  total: number;
  pending: number;
  completed: number;
  overdue: number;
  upcoming: number;
  undatedPending: number;
  dueTodayPending: number;
  completedToday: number;
  tags: string[];
}

export interface TaskSummaryResponse {
  summary: TaskSummary;
}

export interface TaskPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface TaskListResponse {
  tasks: TaskDTO[];
  pagination: TaskPagination;
}

export interface TaskResponse {
  task: TaskDTO;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface UpdateProfilePayload {
  version: number;
  name?: string;
  email?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface DeleteProfilePayload {
  currentPassword: string;
}

export interface CreateTaskPayload {
  title: string;
  description?: string;
  priority?: TaskPriority;
  dueAt?: string | null;
  isAllDay?: boolean;
  tags?: string[];
  subtasks?: SubtaskDTO[];
}

export interface UpdateTaskPayload {
  version: number;
  title?: string;
  description?: string;
  priority?: TaskPriority;
  status?: TaskStatus;
  dueAt?: string | null;
  isAllDay?: boolean;
  tags?: string[];
  subtasks?: SubtaskDTO[];
}

export interface ToggleTaskPayload {
  version: number;
}

export interface ListTasksQuery {
  view?: TaskView;
  priority?: 'all' | TaskPriority;
  tag?: string;
  search?: string;
  sort?: TaskSort;
  order?: SortOrder;
  from?: string;
  to?: string;
  tzOffsetMinutes?: number;
  page?: number;
  limit?: number;
}

import type {
  ApiErrorEnvelope,
  AuthResponse,
  ChangePasswordPayload,
  CreateTaskPayload,
  DeleteProfilePayload,
  DeleteResponse,
  ListTasksQuery,
  LoginPayload,
  MeResponse,
  PasswordChangedResponse,
  ProfileResponse,
  RegisterPayload,
  TaskListResponse,
  TaskResponse,
  TaskSummaryResponse,
  ToggleTaskPayload,
  UpdateProfilePayload,
  UpdateTaskPayload,
  ValidationIssue,
} from '../types/api.ts';

interface ApiErrorInit {
  status: number;
  code: string;
  message: string;
  details?: ValidationIssue[];
  retryAfterSeconds?: number | null;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ValidationIssue[];
  readonly retryAfterSeconds: number | null;

  constructor({
    status,
    code,
    message,
    details = [],
    retryAfterSeconds = null,
  }: ApiErrorInit) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

async function request<T>(
  path: string,
  { method = 'GET', body, signal }: RequestOptions = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  const init: RequestInit = {
    method,
    credentials: 'include',
    headers,
    signal,
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  const res = await fetch(path, init);
  const text = await res.text();
  let data: (T & ApiErrorEnvelope) | null = null;
  try {
    data = text ? (JSON.parse(text) as T & ApiErrorEnvelope) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const retryHeader = res.headers.get('retry-after');
    const retryAfterSeconds = retryHeader ? Number(retryHeader) || null : null;
    const errPayload = data?.error || {};
    throw new ApiError({
      status: res.status,
      code: errPayload.code || 'REQUEST_FAILED',
      message: errPayload.message || `Something went wrong (error ${res.status})`,
      details: Array.isArray(errPayload.details) ? errPayload.details : [],
      retryAfterSeconds,
    });
  }

  return data as T;
}

export const authApi = {
  me({ signal }: { signal?: AbortSignal } = {}): Promise<MeResponse> {
    return request<MeResponse>('/api/auth/me', { signal });
  },
  register({ name, email, password, rememberMe }: RegisterPayload): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: {
        name: String(name ?? ''),
        email: String(email ?? ''),
        password: String(password ?? ''),
        rememberMe: Boolean(rememberMe),
      },
    });
  },
  login({ email, password, rememberMe }: LoginPayload): Promise<AuthResponse> {
    return request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: {
        email: String(email ?? ''),
        password: String(password ?? ''),
        rememberMe: Boolean(rememberMe),
      },
    });
  },
  logout(): Promise<{ loggedOut: boolean }> {
    return request<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' });
  },
};

export const profileApi = {
  get({ signal }: { signal?: AbortSignal } = {}): Promise<ProfileResponse> {
    return request<ProfileResponse>('/api/profile', { signal });
  },
  update({ name, email, version }: UpdateProfilePayload): Promise<ProfileResponse> {
    const payload: UpdateProfilePayload = { version: Number(version) };
    if (name !== undefined) payload.name = name;
    if (email !== undefined) payload.email = email;
    return request<ProfileResponse>('/api/profile', { method: 'PATCH', body: payload });
  },
  changePassword({
    currentPassword,
    newPassword,
  }: ChangePasswordPayload): Promise<PasswordChangedResponse> {
    return request<PasswordChangedResponse>('/api/profile/password', {
      method: 'PATCH',
      body: {
        currentPassword: String(currentPassword ?? ''),
        newPassword: String(newPassword ?? ''),
      },
    });
  },
  deleteAccount({ currentPassword }: DeleteProfilePayload): Promise<DeleteResponse> {
    return request<DeleteResponse>('/api/profile', {
      method: 'DELETE',
      body: { currentPassword: String(currentPassword ?? '') },
    });
  },
};

export const tasksApi = {
  summary({
    tzOffsetMinutes,
    signal,
  }: { tzOffsetMinutes?: number; signal?: AbortSignal } = {}): Promise<TaskSummaryResponse> {
    const params = new URLSearchParams();
    if (tzOffsetMinutes !== undefined) params.set('tzOffsetMinutes', String(tzOffsetMinutes));
    const qs = params.toString();
    return request<TaskSummaryResponse>(`/api/tasks/summary${qs ? `?${qs}` : ''}`, { signal });
  },
  list(
    { view, priority, tag, search, sort, order, from, to, tzOffsetMinutes, page, limit }: ListTasksQuery = {},
    { signal }: { signal?: AbortSignal } = {}
  ): Promise<TaskListResponse> {
    const params = new URLSearchParams();
    if (view) params.set('view', view);
    if (priority) params.set('priority', priority);
    if (tag) params.set('tag', tag);
    if (search) params.set('search', search);
    if (sort) params.set('sort', sort);
    if (order) params.set('order', order);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (tzOffsetMinutes !== undefined) params.set('tzOffsetMinutes', String(tzOffsetMinutes));
    if (page !== undefined) params.set('page', String(page));
    if (limit !== undefined) params.set('limit', String(limit));
    const qs = params.toString();
    return request<TaskListResponse>(`/api/tasks${qs ? `?${qs}` : ''}`, { signal });
  },
  create({
    title,
    description,
    priority,
    dueAt,
    isAllDay,
    tags,
    subtasks,
  }: CreateTaskPayload): Promise<TaskResponse> {
    const normalizedDueAt = dueAt ?? null;
    const payload: CreateTaskPayload = {
      title: String(title ?? ''),
      description: String(description ?? ''),
      priority: priority || 'medium',
      dueAt: normalizedDueAt,
      isAllDay: normalizedDueAt !== null ? Boolean(isAllDay) : false,
    };
    if (tags !== undefined) payload.tags = tags;
    if (subtasks !== undefined) payload.subtasks = subtasks;
    return request<TaskResponse>('/api/tasks', { method: 'POST', body: payload });
  },
  update(
    id: string,
    { version, title, description, priority, status, dueAt, isAllDay, tags, subtasks }: UpdateTaskPayload
  ): Promise<TaskResponse> {
    const payload: UpdateTaskPayload = { version: Number(version) };
    if (title !== undefined) payload.title = title;
    if (description !== undefined) payload.description = description;
    if (priority !== undefined) payload.priority = priority;
    if (status !== undefined) payload.status = status;
    if (dueAt !== undefined) payload.dueAt = dueAt;
    if (dueAt === null) {
      payload.isAllDay = false;
    } else if (isAllDay !== undefined) {
      payload.isAllDay = isAllDay;
    }
    if (tags !== undefined) payload.tags = tags;
    if (subtasks !== undefined) payload.subtasks = subtasks;
    return request<TaskResponse>(`/api/tasks/${id}`, { method: 'PATCH', body: payload });
  },
  toggle(id: string, { version }: ToggleTaskPayload): Promise<TaskResponse> {
    return request<TaskResponse>(`/api/tasks/${id}/toggle`, {
      method: 'PATCH',
      body: { version: Number(version) },
    });
  },
  remove(id: string): Promise<DeleteResponse> {
    return request<DeleteResponse>(`/api/tasks/${id}`, { method: 'DELETE' });
  },
};

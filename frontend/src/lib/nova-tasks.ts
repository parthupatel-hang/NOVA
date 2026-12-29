import { refreshAuthentication } from "@/lib/nova-auth";

const API_BASE =
  (import.meta.env["VITE_NOVA_API_URL"] as string | undefined)?.replace(
    /\/$/,
    "",
  ) || "http://127.0.0.1:8000";

const API_PREFIX = "/api/v1";
const ACCESS_TOKEN_KEY = "nova.accessToken";

export type TaskPriority = "High" | "Medium" | "Low";
export type TaskStatus = "pending" | "completed";

export type ApiTask = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  due_at: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CreateTaskInput = {
  title: string;
  description?: string | null;
  due_at?: string | null;
  priority?: TaskPriority;
};

export type UpdateTaskInput = Partial<{
  title: string;
  description: string | null;
  due_at: string | null;
  priority: TaskPriority;
  status: TaskStatus;
}>;

function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const headers = new Headers(options.headers);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getAccessToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(
    `${API_BASE}${API_PREFIX}${path}`,
    {
      ...options,
      headers,
    },
  );

  if (
    response.status === 401 &&
    retry &&
    localStorage.getItem("nova.refreshToken")
  ) {
    const refreshed = await refreshAuthentication();

    if (refreshed.ok) {
      return request<T>(path, options, false);
    }
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;

    try {
      const payload = await response.json();

      if (
        payload &&
        typeof payload.detail === "string"
      ) {
        message = payload.detail;
      }
    } catch {
      // Keep the status message when the backend returns no JSON body.
    }

    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function listTasks(
  params: {
    status?: TaskStatus;
    priority?: TaskPriority;
    sort_by?:
      | "created_at"
      | "due_at"
      | "priority"
      | "title";
    sort_order?: "asc" | "desc";
  } = {},
) {
  const query = new URLSearchParams();

  if (params.status) {
    query.set("status", params.status);
  }

  if (params.priority) {
    query.set("priority", params.priority);
  }

  if (params.sort_by) {
    query.set("sort_by", params.sort_by);
  }

  if (params.sort_order) {
    query.set("sort_order", params.sort_order);
  }

  const suffix = query.toString()
    ? `?${query.toString()}`
    : "";

  return request<ApiTask[]>(
    `/tasks${suffix}`,
  );
}

export async function createTask(
  input: CreateTaskInput,
) {
  return request<ApiTask>(
    "/tasks",
    {
      method: "POST",
      body: JSON.stringify({
        title: input.title,
        description: input.description ?? null,
        due_at: input.due_at ?? null,
        priority: input.priority ?? "Medium",
      }),
    },
  );
}

export async function updateTask(
  taskId: string,
  input: UpdateTaskInput,
) {
  return request<ApiTask>(
    `/tasks/${encodeURIComponent(taskId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
  );
}

export async function deleteTask(
  taskId: string,
) {
  await request<void>(
    `/tasks/${encodeURIComponent(taskId)}`,
    {
      method: "DELETE",
    },
  );
}
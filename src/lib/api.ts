import type { TaskRecord, UserProfile } from "@/types";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:5000" : "");

type RequestOptions = {
  accessToken: string;
  method?: string;
  body?: unknown;
};

async function request<T>(path: string, options: RequestOptions): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${options.accessToken}`,
      "Content-Type": "application/json"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "Request failed.");
  }

  return (await response.json()) as T;
}

export async function fetchUsers(accessToken: string) {
  return request<{ users: UserProfile[] }>("/api/users", { accessToken });
}

export async function fetchTasks(accessToken: string) {
  return request<{ tasks: TaskRecord[] }>("/api/tasks", { accessToken });
}

export async function createTask(
  accessToken: string,
  payload: { title: string; description: string; assigned_to: string }
) {
  return request<{ task: TaskRecord }>("/api/tasks", {
    accessToken,
    method: "POST",
    body: payload
  });
}

export async function updateTaskStatus(
  accessToken: string,
  taskId: string,
  payload: { status: "open" | "completed" }
) {
  return request<{ task: TaskRecord }>(`/api/tasks/${taskId}`, {
    accessToken,
    method: "PATCH",
    body: payload
  });
}

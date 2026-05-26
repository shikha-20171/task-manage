"use client";

import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { createTask, fetchTasks, fetchUsers, updateTaskStatus } from "@/lib/api";
import { getSupabaseClient, hasSupabaseEnv } from "@/lib/supabase";
import type { TaskRecord, TaskStatus, UserProfile } from "@/types";

type Notice = {
  kind: "success" | "error";
  text: string;
} | null;

const emptyDraft = {
  title: "",
  description: "",
  assigned_to: ""
};

const demoUsers: UserProfile[] = [
  {
    id: "demo-user-1",
    email: "owner@taskflow.demo",
    full_name: "Demo Owner",
    avatar_url: null
  },
  {
    id: "demo-user-2",
    email: "teammate@taskflow.demo",
    full_name: "Demo Teammate",
    avatar_url: null
  },
  {
    id: "demo-user-3",
    email: "designer@taskflow.demo",
    full_name: "Demo Designer",
    avatar_url: null
  }
];

const demoStorageKey = "taskflow-demo-tasks";

function loadDemoTasks() {
  if (typeof window === "undefined") {
    return [] as TaskRecord[];
  }

  const stored = window.localStorage.getItem(demoStorageKey);
  if (!stored) {
    return [] as TaskRecord[];
  }

  try {
    return JSON.parse(stored) as TaskRecord[];
  } catch {
    return [] as TaskRecord[];
  }
}

function saveDemoTasks(tasks: TaskRecord[]) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(demoStorageKey, JSON.stringify(tasks));
}

function formatDisplayName(user: UserProfile | null | undefined) {
  if (!user) {
    return "Unknown user";
  }

  return user.full_name?.trim() || user.email;
}

function formatDate(value: string | null) {
  if (!value) {
    return "Not completed";
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

export function TaskManager() {
  const supabase = useMemo(
    () => (typeof window === "undefined" ? null : getSupabaseClient()),
    []
  );
  const isSupabaseConfigured = hasSupabaseEnv();
  const isDemoMode = !isSupabaseConfigured;
  const [session, setSession] = useState<Session | null>(null);
  const [users, setUsers] = useState<UserProfile[]>(() =>
    isDemoMode ? demoUsers : []
  );
  const [tasks, setTasks] = useState<TaskRecord[]>(() =>
    isDemoMode ? loadDemoTasks() : []
  );
  const [draft, setDraft] = useState(() => ({
    ...emptyDraft,
    assigned_to: isDemoMode ? demoUsers[1]?.id || demoUsers[0]?.id || "" : ""
  }));
  const [loading, setLoading] = useState(!isDemoMode);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [filter, setFilter] = useState<"all" | TaskStatus>("all");

  useEffect(() => {
    if (isDemoMode || !supabase) {
      return;
    }

    const bootstrap = async () => {
      const {
        data: { session: currentSession }
      } = await supabase.auth.getSession();

      setSession(currentSession);
      setLoading(false);
    };

    void bootstrap();

    if (!supabase) {
      return;
    }

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [isDemoMode, supabase]);

  useEffect(() => {
    if (isDemoMode) {
      return;
    }

    const syncData = async () => {
      if (!session?.access_token) {
        setTasks([]);
        setUsers([]);
        return;
      }

      try {
        const [usersResponse, tasksResponse] = await Promise.all([
          fetchUsers(session.access_token),
          fetchTasks(session.access_token)
        ]);

        setUsers(usersResponse.users);
        setTasks(tasksResponse.tasks);
        setDraft((current) => ({
          ...current,
          assigned_to: current.assigned_to || usersResponse.users[0]?.id || ""
        }));
      } catch (error) {
        setNotice({
          kind: "error",
          text: error instanceof Error ? error.message : "Unable to load tasks."
        });
      }
    };

    void syncData();
  }, [isDemoMode, session]);

  const filteredTasks = useMemo(() => {
    if (filter === "all") {
      return tasks;
    }

    return tasks.filter((task) => task.status === filter);
  }, [filter, tasks]);

  const stats = useMemo(
    () => ({
      total: tasks.length,
      open: tasks.filter((task) => task.status === "open").length,
      done: tasks.filter((task) => task.status === "completed").length
    }),
    [tasks]
  );

  const signInWithGoogle = async () => {
    setNotice(null);
    if (!supabase || !isSupabaseConfigured) {
      setNotice({
        kind: "error",
        text:
          "Supabase is not configured yet. Add your public Supabase keys and restart the app."
      });
      return;
    }

    const redirectTo = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo
      }
    });

    if (error) {
      setNotice({ kind: "error", text: error.message });
    }
  };

  const signOut = async () => {
    if (!supabase) {
      return;
    }

    await supabase.auth.signOut();
    setNotice({ kind: "success", text: "Signed out successfully." });
  };

  const handleCreateTask = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isDemoMode) {
      const creator = demoUsers[0];
      const assignee = demoUsers.find((user) => user.id === draft.assigned_to) ?? null;
      const task: TaskRecord = {
        id: `demo-${crypto.randomUUID()}`,
        title: draft.title.trim(),
        description: draft.description.trim() || null,
        status: "open",
        created_at: new Date().toISOString(),
        completed_at: null,
        created_by: creator.id,
        assigned_to: draft.assigned_to,
        creator,
        assignee
      };

      if (!task.title) {
        setNotice({ kind: "error", text: "Task title is required." });
        return;
      }

      const nextTasks = [task, ...tasks];
      setTasks(nextTasks);
      saveDemoTasks(nextTasks);
      setDraft({
        ...emptyDraft,
        assigned_to: draft.assigned_to
      });
      setNotice({
        kind: "success",
        text: "Demo task created successfully."
      });
      return;
    }

    if (!session?.access_token) {
      setNotice({ kind: "error", text: "Please sign in first." });
      return;
    }

    if (!draft.assigned_to) {
      setNotice({ kind: "error", text: "Select a teammate to assign this task." });
      return;
    }

    setSubmitting(true);
    setNotice(null);

    try {
      const response = await createTask(session.access_token, draft);
      setTasks((current) => [response.task, ...current]);
      setDraft({
        ...emptyDraft,
        assigned_to: draft.assigned_to
      });
      setNotice({ kind: "success", text: "Task created and notification sent." });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Task creation failed."
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (taskId: string, status: TaskStatus) => {
    if (isDemoMode) {
      const nextTasks = tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              status,
              completed_at: status === "completed" ? new Date().toISOString() : null
            }
          : task
      );
      setTasks(nextTasks);
      saveDemoTasks(nextTasks);
      setNotice({
        kind: "success",
        text: status === "completed" ? "Demo task completed." : "Demo task reopened."
      });
      return;
    }

    if (!session?.access_token) {
      return;
    }

    try {
      const response = await updateTaskStatus(session.access_token, taskId, { status });
      setTasks((current) =>
        current.map((task) => (task.id === taskId ? response.task : task))
      );
      setNotice({
        kind: "success",
        text:
          status === "completed"
            ? "Task marked complete and notifications sent."
            : "Task reopened."
      });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Unable to update task."
      });
    }
  };

  return (
    <main className="shell">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">Google OAuth + Supabase + Flask + Gmail</span>
          <h1>TaskFlow keeps every assignment visible and accountable.</h1>
          <p>
            Sign in with Google, create tasks in seconds, assign them to teammates,
            and trigger email updates automatically when work begins or wraps up.
          </p>
          <div className="hero-badges">
            <span>OAuth 2.0 with Google</span>
            <span>Supabase Postgres</span>
            <span>Flask API</span>
            <span>Gmail SMTP alerts</span>
          </div>
        </div>
        <aside className="hero-panel">
          <h2>Live workspace summary</h2>
          <p>The dashboard below reflects the real data in your Supabase project.</p>
          <div className="metric-grid">
            <div className="metric">
              <span>Total tasks</span>
              <strong>{stats.total}</strong>
            </div>
            <div className="metric">
              <span>Open tasks</span>
              <strong>{stats.open}</strong>
            </div>
            <div className="metric">
              <span>Completed tasks</span>
              <strong>{stats.done}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="app-grid">
        <div className="stack">
          <div className="app-card">
            <h3>Account</h3>
            <p className="helper">
              Use your Gmail account to create a new profile or sign back in. Supabase
              handles the Google OAuth flow.
            </p>

            {isDemoMode ? null : loading ? (
              <div className="notice">Checking your session...</div>
            ) : session?.user ? (
              <div className="session-card">
                <div>
                  <strong>{session.user.user_metadata.full_name || session.user.email}</strong>
                  <div className="small">{session.user.email}</div>
                </div>
                <button className="ghost-button" onClick={signOut} type="button">
                  Sign out
                </button>
              </div>
            ) : (
              <button className="primary-button signin-button" onClick={signInWithGoogle} type="button">
                Continue with Google
              </button>
            )}
          </div>

          <div className="app-card">
            <h3>Create a task</h3>
            <p className="helper">
              Assign tasks to any registered user. The assignee receives a Gmail
              notification immediately.
            </p>

            <form className="stack" onSubmit={handleCreateTask}>
              <div className="field">
                <label htmlFor="title">Title</label>
                <input
                  id="title"
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, title: event.target.value }))
                  }
                  placeholder="Prepare weekly product report"
                  required
                  value={draft.title}
                />
              </div>

              <div className="field">
                <label htmlFor="description">Description</label>
                <textarea
                  id="description"
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      description: event.target.value
                    }))
                  }
                  placeholder="Include blockers, owners, and deadlines."
                  value={draft.description}
                />
              </div>

              <div className="field">
                <label htmlFor="assigned_to">Assign to</label>
                <select
                  id="assigned_to"
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      assigned_to: event.target.value
                    }))
                  }
                  required
                  value={draft.assigned_to}
                >
                  <option value="">Select a teammate</option>
                  {users.map((user) => (
                    <option key={user.id} value={user.id}>
                      {formatDisplayName(user)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                className="primary-button"
                disabled={submitting || (!isDemoMode && !session?.user)}
                type="submit"
              >
                {submitting ? "Creating..." : "Create task"}
              </button>
            </form>
          </div>
        </div>

        <div className="app-card">
          <div className="toolbar">
            <div>
              <h3>Your tasks</h3>
              <p className="helper">
                Tasks created by you or assigned to you appear here. Completing one sends a Gmail update.
              </p>
            </div>
            <div className="filter-row">
              <button className="ghost-button" onClick={() => setFilter("all")} type="button">
                All
              </button>
              <button className="ghost-button" onClick={() => setFilter("open")} type="button">
                Open
              </button>
              <button className="ghost-button" onClick={() => setFilter("completed")} type="button">
                Completed
              </button>
            </div>
          </div>

          {notice ? (
            <div className={`notice ${notice.kind}`}>{notice.text}</div>
          ) : null}

          <div className="task-list">
            {filteredTasks.length === 0 ? (
              <div className="empty-state">
                No tasks yet. Sign in, create the first assignment, and the list will populate here.
              </div>
            ) : (
              filteredTasks.map((task) => {
                const isComplete = task.status === "completed";

                return (
                  <article className="task-card" key={task.id}>
                    <div className="task-head">
                      <div>
                        <p className="task-title">{task.title}</p>
                        <div className="status-pill">
                          {isComplete ? "Completed" : "Open"}
                        </div>
                      </div>
                      <div className="small">
                        Created {formatDate(task.created_at)}
                      </div>
                    </div>

                    {task.description ? (
                      <p className="task-description">{task.description}</p>
                    ) : null}

                    <div className="task-meta">
                      <span>Assigned to {formatDisplayName(task.assignee)}</span>
                      <span>Created by {formatDisplayName(task.creator)}</span>
                      <span>Completed {formatDate(task.completed_at)}</span>
                    </div>

                    <div className="task-actions">
                      <button
                        className={`status-button ${isComplete ? "" : "is-complete"}`}
                        onClick={() =>
                          void handleStatusChange(task.id, isComplete ? "open" : "completed")
                        }
                        type="button"
                      >
                        {isComplete ? "Reopen task" : "Mark complete"}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

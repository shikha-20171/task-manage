export type TaskStatus = "open" | "completed";

export type UserProfile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
};

export type TaskRecord = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  created_at: string;
  completed_at: string | null;
  created_by: string;
  assigned_to: string;
  creator: UserProfile | null;
  assignee: UserProfile | null;
};


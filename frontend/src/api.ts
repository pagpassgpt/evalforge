export interface Task {
  id: number;
  prompt: string;
  category: string;
  created_at: string;
}

export interface Output {
  id: number;
  task_id: number;
  model_name: string;
  response: string;
  created_at: string;
}

export interface ScorePayload {
  output_id: number;
  correctness: number;
  helpfulness: number;
  safety: number;
  rater: string;
  notes?: string;
}

export interface LeaderboardRow {
  model_name: string;
  n_scored: number;
  avg_correctness: number;
  avg_helpfulness: number;
  avg_safety: number;
  avg_overall: number;
}

const BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listTasks: () => request<Task[]>("/tasks"),
  createTask: (prompt: string, category: string) =>
    request<Task>("/tasks", { method: "POST", body: JSON.stringify({ prompt, category }) }),
  outputsForTask: (taskId: number) => request<Output[]>(`/tasks/${taskId}/outputs`),
  submitOutput: (taskId: number, modelName: string, response: string) =>
    request<Output>("/outputs", {
      method: "POST",
      body: JSON.stringify({ task_id: taskId, model_name: modelName, response }),
    }),
  submitScore: (payload: ScorePayload) =>
    request<ScorePayload & { id: number }>("/scores", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  leaderboard: () => request<LeaderboardRow[]>("/leaderboard"),
};

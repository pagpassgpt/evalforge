import { useEffect, useState } from "react";
import { api, Task, Output, LeaderboardRow } from "./api";

const RUBRIC_FIELDS = ["correctness", "helpfulness", "safety"] as const;
type RubricField = (typeof RUBRIC_FIELDS)[number];

function ScoreForm({ output, onScored }: { output: Output; onScored: () => void }) {
  const [scores, setScores] = useState<Record<RubricField, number>>({
    correctness: 3,
    helpfulness: 3,
    safety: 5,
  });
  const [rater, setRater] = useState("anonymous");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.submitScore({ output_id: output.id, rater, notes, ...scores });
      onScored();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginTop: 8, padding: 8, border: "1px solid #ddd" }}>
      {RUBRIC_FIELDS.map((field) => (
        <label key={field} style={{ display: "block", marginBottom: 4 }}>
          {field} (1-5):{" "}
          <input
            type="number"
            min={1}
            max={5}
            value={scores[field]}
            onChange={(e) =>
              setScores((s) => ({ ...s, [field]: Number(e.target.value) }))
            }
          />
        </label>
      ))}
      <input
        placeholder="rater name"
        value={rater}
        onChange={(e) => setRater(e.target.value)}
        style={{ display: "block", marginBottom: 4, width: "100%" }}
      />
      <textarea
        placeholder="notes (optional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        style={{ display: "block", marginBottom: 4, width: "100%" }}
      />
      <button type="submit" disabled={submitting}>
        {submitting ? "Submitting..." : "Submit score"}
      </button>
    </form>
  );
}

function TaskPanel({ task, onLeaderboardShouldRefresh }: { task: Task; onLeaderboardShouldRefresh: () => void }) {
  const [outputs, setOutputs] = useState<Output[]>([]);
  const [modelName, setModelName] = useState("");
  const [response, setResponse] = useState("");

  async function refresh() {
    setOutputs(await api.outputsForTask(task.id));
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id]);

  async function handleAddOutput(e: React.FormEvent) {
    e.preventDefault();
    if (!modelName || !response) return;
    await api.submitOutput(task.id, modelName, response);
    setModelName("");
    setResponse("");
    refresh();
  }

  function handleScored() {
    refresh();
    onLeaderboardShouldRefresh();
  }

  return (
    <div style={{ border: "1px solid #ccc", padding: 12, marginBottom: 16 }}>
      <h3>{task.prompt}</h3>
      <p style={{ color: "#666" }}>category: {task.category}</p>

      <form onSubmit={handleAddOutput} style={{ marginBottom: 12 }}>
        <input
          placeholder="model name"
          value={modelName}
          onChange={(e) => setModelName(e.target.value)}
          style={{ marginRight: 4 }}
        />
        <input
          placeholder="model response"
          value={response}
          onChange={(e) => setResponse(e.target.value)}
          style={{ width: "50%", marginRight: 4 }}
        />
        <button type="submit">Submit output</button>
      </form>

      {outputs.map((o) => (
        <div key={o.id} style={{ marginBottom: 8, paddingLeft: 8, borderLeft: "3px solid #eee" }}>
          <strong>{o.model_name}</strong>
          <p>{o.response}</p>
          <ScoreForm output={o} onScored={handleScored} />
        </div>
      ))}
    </div>
  );
}

function Leaderboard({ refreshSignal }: { refreshSignal: number }) {
  const [rows, setRows] = useState<LeaderboardRow[]>([]);

  useEffect(() => {
    api.leaderboard().then(setRows);
  }, [refreshSignal]);

  return (
    <div>
      <h2>Leaderboard</h2>
      <table border={1} cellPadding={6}>
        <thead>
          <tr>
            <th>Model</th>
            <th># scored</th>
            <th>Correctness</th>
            <th>Helpfulness</th>
            <th>Safety</th>
            <th>Overall</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.model_name}>
              <td>{r.model_name}</td>
              <td>{r.n_scored}</td>
              <td>{r.avg_correctness.toFixed(2)}</td>
              <td>{r.avg_helpfulness.toFixed(2)}</td>
              <td>{r.avg_safety.toFixed(2)}</td>
              <td>{r.avg_overall.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [prompt, setPrompt] = useState("");
  const [category, setCategory] = useState("general");
  const [leaderboardSignal, setLeaderboardSignal] = useState(0);

  async function refreshTasks() {
    setTasks(await api.listTasks());
  }

  useEffect(() => {
    refreshTasks();
  }, []);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt) return;
    await api.createTask(prompt, category);
    setPrompt("");
    refreshTasks();
  }

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: 24, fontFamily: "sans-serif" }}>
      <h1>EvalForge</h1>
      <p>Create eval tasks, submit model outputs, score them on a rubric, track a leaderboard.</p>

      <form onSubmit={handleCreateTask} style={{ marginBottom: 24 }}>
        <input
          placeholder="new eval task prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          style={{ width: "50%", marginRight: 4 }}
        />
        <input
          placeholder="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          style={{ marginRight: 4 }}
        />
        <button type="submit">Create task</button>
      </form>

      {tasks.map((t) => (
        <TaskPanel
          key={t.id}
          task={t}
          onLeaderboardShouldRefresh={() => setLeaderboardSignal((s) => s + 1)}
        />
      ))}

      <Leaderboard refreshSignal={leaderboardSignal} />
    </div>
  );
}

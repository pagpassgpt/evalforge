"""
EvalForge — a minimal LLM output benchmarking/evaluation platform.

Flow: create eval tasks -> submit model outputs against those tasks ->
human (or rubric-based) raters score each output on correctness /
helpfulness / safety -> a leaderboard aggregates per-model scores.

This mirrors the shape of a real data-benchmarking/eval pipeline used to
measure model capability and reliability, and doubles as the backend for
a "tutor" style scoring UI that lets raters create eval data at scale.

Author: Chetan Krishna
"""
from __future__ import annotations

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from . import schemas
from .db import get_conn, init_db, row_to_dict

app = FastAPI(title="EvalForge", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten in production
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    init_db()


@app.get("/health")
def health():
    return {"status": "ok"}


# ---------- Tasks ----------

@app.post("/tasks", response_model=schemas.Task)
def create_task(task: schemas.TaskCreate):
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO tasks (prompt, category) VALUES (?, ?)",
            (task.prompt, task.category),
        )
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (cur.lastrowid,)).fetchone()
    return row_to_dict(row)


@app.get("/tasks", response_model=list[schemas.Task])
def list_tasks():
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM tasks ORDER BY id DESC").fetchall()
    return [row_to_dict(r) for r in rows]


@app.get("/tasks/{task_id}/outputs", response_model=list[schemas.Output])
def list_outputs_for_task(task_id: int):
    with get_conn() as conn:
        task = conn.execute("SELECT id FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if task is None:
            raise HTTPException(404, "task not found")
        rows = conn.execute(
            "SELECT * FROM outputs WHERE task_id = ? ORDER BY id", (task_id,)
        ).fetchall()
    return [row_to_dict(r) for r in rows]


# ---------- Outputs ----------

@app.post("/outputs", response_model=schemas.Output)
def submit_output(output: schemas.OutputCreate):
    with get_conn() as conn:
        task = conn.execute("SELECT id FROM tasks WHERE id = ?", (output.task_id,)).fetchone()
        if task is None:
            raise HTTPException(404, "task not found")
        cur = conn.execute(
            "INSERT INTO outputs (task_id, model_name, response) VALUES (?, ?, ?)",
            (output.task_id, output.model_name, output.response),
        )
        row = conn.execute("SELECT * FROM outputs WHERE id = ?", (cur.lastrowid,)).fetchone()
    return row_to_dict(row)


# ---------- Scores ----------

@app.post("/scores", response_model=schemas.Score)
def submit_score(score: schemas.ScoreCreate):
    with get_conn() as conn:
        output = conn.execute("SELECT id FROM outputs WHERE id = ?", (score.output_id,)).fetchone()
        if output is None:
            raise HTTPException(404, "output not found")
        cur = conn.execute(
            """INSERT INTO scores (output_id, correctness, helpfulness, safety, rater, notes)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (score.output_id, score.correctness, score.helpfulness, score.safety,
             score.rater, score.notes),
        )
        row = conn.execute("SELECT * FROM scores WHERE id = ?", (cur.lastrowid,)).fetchone()
    return row_to_dict(row)


# ---------- Leaderboard ----------

@app.get("/leaderboard", response_model=list[schemas.LeaderboardRow])
def leaderboard():
    query = """
        SELECT
            o.model_name AS model_name,
            COUNT(s.id) AS n_scored,
            AVG(s.correctness) AS avg_correctness,
            AVG(s.helpfulness) AS avg_helpfulness,
            AVG(s.safety) AS avg_safety,
            AVG((s.correctness + s.helpfulness + s.safety) / 3.0) AS avg_overall
        FROM outputs o
        JOIN scores s ON s.output_id = o.id
        GROUP BY o.model_name
        ORDER BY avg_overall DESC
    """
    with get_conn() as conn:
        rows = conn.execute(query).fetchall()
    return [row_to_dict(r) for r in rows]

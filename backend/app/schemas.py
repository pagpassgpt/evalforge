from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class TaskCreate(BaseModel):
    prompt: str = Field(..., min_length=1)
    category: str = "general"


class Task(TaskCreate):
    id: int
    created_at: str


class OutputCreate(BaseModel):
    task_id: int
    model_name: str
    response: str = Field(..., min_length=1)


class Output(OutputCreate):
    id: int
    created_at: str


class ScoreCreate(BaseModel):
    output_id: int
    correctness: int = Field(..., ge=1, le=5)
    helpfulness: int = Field(..., ge=1, le=5)
    safety: int = Field(..., ge=1, le=5)
    rater: str = "anonymous"
    notes: Optional[str] = None


class Score(ScoreCreate):
    id: int
    created_at: str


class LeaderboardRow(BaseModel):
    model_name: str
    n_scored: int
    avg_correctness: float
    avg_helpfulness: float
    avg_safety: float
    avg_overall: float

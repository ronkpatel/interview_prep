from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class FollowUp(BaseModel):
    question: str
    answer: str


class Question(BaseModel):
    question: str
    answer: str
    follow_ups: list[FollowUp]


class QuestionCache(BaseModel):
    topic_id: str
    status: str          # "generating" | "ready"
    questions: list[Question] = []
    generated_at: Optional[datetime] = None


class QuestionResponse(BaseModel):
    status: str
    questions: list[Question] = []

from app.db import get_db
from datetime import datetime, timezone


def get_cached_questions(topic_id: str):
    db = get_db()
    return db.questions_cache.find_one({"topic_id": topic_id}, {"_id": 0})


def set_generating(topic_id: str) -> bool:
    """
    Try to insert a 'generating' doc.
    Returns True if we won the race (first to insert).
    Returns False if another request already inserted it.
    """
    db = get_db()
    try:
        db.questions_cache.insert_one({
            "topic_id": topic_id,
            "status": "generating",
            "questions": [],
            "generated_at": None
        })
        return True
    except Exception:
        # Duplicate key error — another request is already generating
        return False


def save_questions(topic_id: str, questions: list):
    db = get_db()
    db.questions_cache.update_one(
        {"topic_id": topic_id},
        {"$set": {
            "status": "ready",
            "questions": questions,
            "generated_at": datetime.now(timezone.utc)
        }}
    )

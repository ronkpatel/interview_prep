from fastapi import APIRouter, HTTPException, BackgroundTasks
from app.services.cache_service import get_cached_questions, set_generating, save_questions
from app.services.groq_service import generate_questions
from app.db import get_db

router = APIRouter()


def _generate_and_cache(topic_id: str, topic_title: str, chapter_title: str):
    """Runs in background. Generates questions and saves to cache."""
    try:
        questions = generate_questions(topic_title, chapter_title)
        save_questions(topic_id, questions)
    except Exception as e:
        # On failure, remove the generating doc so the next request can retry
        db = get_db()
        db.questions_cache.delete_one({"topic_id": topic_id, "status": "generating"})
        print(f"[ERROR] Failed to generate questions for {topic_id}: {e}")


def _get_chapter_and_topic(topic_id: str):
    """
    Looks up a topic_id across ALL curriculum domains.
    Returns (topic_title, chapter_title) or raises 404.
    Handles both flat chapters and subchaptered chapters.
    """
    db = get_db()
    for curriculum in db.curriculum.find({}, {"_id": 0}):
        for chapter in curriculum.get("chapters", []):
            # Flat chapter
            for topic in chapter.get("topics", []):
                if topic["topic_id"] == topic_id:
                    return topic["title"], chapter["title"]
            # Subchaptered chapter
            for sub in chapter.get("subchapters", []):
                for topic in sub.get("topics", []):
                    if topic["topic_id"] == topic_id:
                        return topic["title"], f"{chapter['title']} — {sub['title']}"

    raise HTTPException(status_code=404, detail=f"Topic '{topic_id}' not found")


@router.get("/{topic_id}")
def get_questions(topic_id: str, background_tasks: BackgroundTasks):
    # 1. Check cache
    cached = get_cached_questions(topic_id)

    if cached:
        if cached["status"] == "ready":
            return {"status": "ready", "questions": cached["questions"]}
        if cached["status"] == "generating":
            return {"status": "generating", "questions": []}

    # 2. Cache miss — look up topic details
    topic_title, chapter_title = _get_chapter_and_topic(topic_id)

    # 3. Try to claim generation (race condition protection via unique index)
    won_race = set_generating(topic_id)
    if not won_race:
        return {"status": "generating", "questions": []}

    # 4. Kick off generation in background
    background_tasks.add_task(_generate_and_cache, topic_id, topic_title, chapter_title)

    return {"status": "generating", "questions": []}

from fastapi import APIRouter, HTTPException
from app.db import get_db

router = APIRouter()


@router.get("/")
def get_all_domains():
    """Returns list of domains for nav bar."""
    db = get_db()
    domains = db.curriculum.find({}, {"_id": 0, "domain": 1, "title": 1, "order": 1})
    return sorted(list(domains), key=lambda x: x["order"])


@router.get("/{domain}")
def get_domain_curriculum(domain: str):
    """Returns full chapter/topic tree for a domain."""
    db = get_db()
    doc = db.curriculum.find_one({"domain": domain}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail=f"Domain '{domain}' not found")
    return doc

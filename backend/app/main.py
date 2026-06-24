import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import questions, curriculum

app = FastAPI(title="Interview Prep API")

# Dev origins always allowed; production origins come from ALLOWED_ORIGINS env var
# Set ALLOWED_ORIGINS=https://your-app.vercel.app in Render dashboard after deploy
_extra = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]
origins = ["http://localhost:5173", "http://localhost:4173"] + _extra

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(curriculum.router, prefix="/curriculum", tags=["curriculum"])
app.include_router(questions.router, prefix="/questions", tags=["questions"])


@app.get("/health")
def health():
    return {"status": "ok"}

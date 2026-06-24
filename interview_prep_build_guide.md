# Interview Prep App — Complete Build Guide

**Stack:** React + Vite (Vercel) · FastAPI (Render.com) · MongoDB Atlas · Groq compound  
**Total topics:** 906 across 20 chapters

---

## Table of Contents

1. [Prerequisites & Accounts](#1-prerequisites--accounts)
2. [Repository Setup](#2-repository-setup)
3. [MongoDB Atlas Setup](#3-mongodb-atlas-setup)
4. [Backend — FastAPI](#4-backend--fastapi)
5. [Groq Integration](#5-groq-integration)
6. [Frontend — React + Vite](#6-frontend--react--vite)
7. [LocalStorage State Layer](#7-localstorage-state-layer)
8. [Deploy Backend to Render.com](#8-deploy-backend-to-rendercom)
9. [Deploy Frontend to Vercel](#9-deploy-frontend-to-vercel)
10. [End-to-End Testing Checklist](#10-end-to-end-testing-checklist)
11. [Subchapter Handling Reference](#11-subchapter-handling-reference)

---

## 1. Prerequisites & Accounts

### Accounts to create (all free tier)

| Service | URL | What you need |
|---|---|---|
| GitHub | github.com | Repo to connect Vercel + Render |
| MongoDB Atlas | cloud.mongodb.com | M0 free cluster |
| Groq | console.groq.com | API key |
| Render.com | render.com | Web service for FastAPI |
| Vercel | vercel.com | Frontend hosting |

### Local tools required

```bash
# Check these are installed
node --version       # >= 18
python3 --version    # >= 3.11
pip3 --version
git --version

# Install if missing
brew install node python git   # macOS
```

---

## 2. Repository Setup

### 2.1 Create the repo

```bash
mkdir interview-prep
cd interview-prep
git init
```

### 2.2 Create folder structure

```bash
mkdir -p frontend/src/{data,components,pages,hooks,utils}
mkdir -p backend/app/{routes,services,models}
touch backend/app/__init__.py
touch backend/app/routes/__init__.py
touch backend/app/services/__init__.py
touch backend/app/models/__init__.py
```

### 2.3 Create .gitignore

```bash
cat > .gitignore << 'EOF'
# Python
__pycache__/
*.pyc
.env
venv/
.venv/

# Node
node_modules/
dist/
.env.local
.env.production

# OS
.DS_Store
EOF
```

### 2.4 Push to GitHub

```bash
git add .
git commit -m "initial structure"
gh repo create interview-prep --public --push   # or create manually on github.com
```

---

## 3. MongoDB Atlas Setup

### 3.1 Create cluster

1. Go to cloud.mongodb.com → Create a deployment
2. Choose **M0 Free** tier
3. Provider: AWS, Region: pick closest to you
4. Cluster name: `interview-prep`
5. Click **Create**

### 3.2 Create database user

1. Security → Database Access → Add New Database User
2. Username: `interview_user`
3. Password: generate a strong one, **save it**
4. Role: `readWriteAnyDatabase`
5. Click **Add User**

### 3.3 Whitelist IP

1. Security → Network Access → Add IP Address
2. For development: **Add Current IP Address**
3. For production (Render): click **Allow Access from Anywhere** (`0.0.0.0/0`)
   - This is fine for a 5-user personal tool

### 3.4 Get connection string

1. Clusters → Connect → Drivers → Python
2. Copy the string, looks like:
   ```
   mongodb+srv://interview_user:<password>@interview-prep.xxxxx.mongodb.net/
   ```
3. Replace `<password>` with your actual password
4. Add database name at end: `...mongodb.net/interview_prep`

### 3.5 Create collections and indexes

In Atlas UI → Collections → Create Database:
- Database name: `interview_prep`
- Collection name: `curriculum`

Then create second collection: `questions_cache`

**Create indexes** (Atlas UI → Collections → `questions_cache` → Indexes → Create Index):

```json
{ "topic_id": 1 }
```
Set as **unique index**.

### 3.6 Insert the curriculum document

1. Atlas UI → Collections → `curriculum` → Insert Document
2. Paste the entire `ml_curriculum.json` content
3. Click Insert

---

## 4. Backend — FastAPI

### 4.1 Setup Python environment

```bash
cd backend
python3 -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
```

### 4.2 Install dependencies

```bash
pip install fastapi uvicorn pymongo python-dotenv groq
pip freeze > requirements.txt
```

### 4.3 Create .env

```bash
cat > .env << 'EOF'
MONGO_URI=mongodb+srv://interview_user:<password>@interview-prep.xxxxx.mongodb.net/interview_prep
GROQ_API_KEY=gsk_xxxxxxxxxxxxxxxxxxxx
EOF
```

### 4.4 db.py — MongoDB connection

```python
# backend/app/db.py
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure
import os
from dotenv import load_dotenv

load_dotenv()

_client = None

def get_db():
    global _client
    if _client is None:
        _client = MongoClient(os.getenv("MONGO_URI"))
    return _client["interview_prep"]
```

### 4.5 models/question.py — Pydantic models

```python
# backend/app/models/question.py
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class FollowUp(BaseModel):
    question: str

class Question(BaseModel):
    question: str
    answer: str
    follow_ups: list[str]

class QuestionCache(BaseModel):
    topic_id: str
    status: str          # "generating" | "ready"
    questions: list[Question] = []
    generated_at: Optional[datetime] = None

class QuestionResponse(BaseModel):
    status: str
    questions: list[Question] = []
```

### 4.6 services/cache_service.py

```python
# backend/app/services/cache_service.py
from app.db import get_db
from datetime import datetime, timezone

def get_cached_questions(topic_id: str):
    db = get_db()
    return db.questions_cache.find_one({"topic_id": topic_id}, {"_id": 0})

def set_generating(topic_id: str) -> bool:
    """
    Try to insert a 'generating' doc.
    Returns True if we won the race (first to insert).
    Returns False if another request already inserted it (race condition).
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
```

### 4.7 services/groq_service.py

```python
# backend/app/services/groq_service.py
import os
import json
import re
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

SYSTEM_PROMPT = """You are a senior technical interviewer with 15 years of ML/AI experience.
Generate exactly 10 interview questions for the given topic.

IMPORTANT: Return ONLY a valid JSON array. No markdown, no preamble, no explanation.
No ```json fences. Just the raw array starting with [ and ending with ].

Each object in the array must have exactly these keys:
{
  "question": "the interview question",
  "answer": "2-4 sentence answer a strong candidate would give. Concise, technically accurate, no fluff. Written as if the candidate is speaking.",
  "follow_ups": ["follow-up 1", "follow-up 2", "follow-up 3"]
}"""

def generate_questions(topic_title: str, chapter_title: str) -> list:
    """
    Calls groq/compound with web search grounding.
    Returns list of 10 question dicts.
    Raises on failure.
    """
    user_prompt = f"""Generate 10 technical interview questions for the topic: "{topic_title}"
This topic is part of the chapter: "{chapter_title}"
Search for current best practices and commonly asked interview questions on this topic.
Return the JSON array only."""

    response = client.chat.completions.create(
        model="groq/compound",
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt}
        ],
        temperature=0.3
    )

    raw = response.choices[0].message.content.strip()

    # Strip markdown fences if model ignores instructions
    raw = re.sub(r"^```json\s*", "", raw)
    raw = re.sub(r"^```\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    raw = raw.strip()

    questions = json.loads(raw)

    # Validate structure
    if not isinstance(questions, list) or len(questions) != 10:
        raise ValueError(f"Expected 10 questions, got {len(questions) if isinstance(questions, list) else 'non-list'}")

    for q in questions:
        if not all(k in q for k in ("question", "answer", "follow_ups")):
            raise ValueError("Question missing required keys")
        if len(q["follow_ups"]) != 3:
            raise ValueError("Each question must have exactly 3 follow-ups")

    return questions
```

### 4.8 routes/questions.py

```python
# backend/app/routes/questions.py
import threading
from fastapi import APIRouter, HTTPException, BackgroundTasks
from app.services.cache_service import get_cached_questions, set_generating, save_questions
from app.services.groq_service import generate_questions
from app.db import get_db

router = APIRouter()

def _generate_and_cache(topic_id: str, topic_title: str, chapter_title: str):
    """Runs in background thread. Generates questions and saves to cache."""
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
    Looks up a topic_id in the curriculum.
    Returns (topic_title, chapter_title) or raises 404.
    Handles both flat chapters and subchaptered chapters.
    """
    db = get_db()
    curriculum = db.curriculum.find_one({"domain": "ml"}, {"_id": 0})
    if not curriculum:
        raise HTTPException(status_code=404, detail="Curriculum not found")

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

    # 3. Try to claim generation (race condition protection)
    won_race = set_generating(topic_id)
    if not won_race:
        # Another request already started generation
        return {"status": "generating", "questions": []}

    # 4. Kick off generation in background
    background_tasks.add_task(_generate_and_cache, topic_id, topic_title, chapter_title)

    return {"status": "generating", "questions": []}
```

### 4.9 routes/curriculum.py

```python
# backend/app/routes/curriculum.py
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
```

### 4.10 main.py

```python
# backend/app/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import questions, curriculum

app = FastAPI(title="Interview Prep API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "https://your-app.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(curriculum.router, prefix="/curriculum", tags=["curriculum"])
app.include_router(questions.router, prefix="/questions", tags=["questions"])

@app.get("/health")
def health():
    return {"status": "ok"}
```

### 4.11 Run and test locally

```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --reload --port 8000
```

Test in browser:
- `http://localhost:8000/health` → `{"status": "ok"}`
- `http://localhost:8000/curriculum/` → list of domains
- `http://localhost:8000/curriculum/ml` → full ML curriculum
- `http://localhost:8000/questions/ml-fundamentals-supervised-learning` → triggers generation

---

## 5. Groq Integration

### 5.1 Get your API key

1. Go to console.groq.com
2. API Keys → Create API Key
3. Name it `interview-prep`
4. Copy and save it immediately (shown once)
5. Add to `backend/.env`

### 5.2 Test the Groq call in isolation

```python
# backend/test_groq.py — run once to verify the integration
import sys
sys.path.insert(0, '.')
from app.services.groq_service import generate_questions

questions = generate_questions("Linear Regression", "Classical Machine Learning")
for i, q in enumerate(questions, 1):
    print(f"\nQ{i}: {q['question']}")
    print(f"A: {q['answer'][:100]}...")
    print(f"FU: {q['follow_ups']}")
```

```bash
cd backend && python test_groq.py
```

### 5.3 Groq rate limits to know

| Model | Free RPM | Free RPD |
|---|---|---|
| groq/compound | 15 | 500 |

For 5 users hitting cold cache topics, 500 RPD is plenty. Generation is cached after first call so the same topic never calls Groq twice.

---

## 6. Frontend — React + Vite

### 6.1 Initialize Vite project

```bash
cd frontend
npm create vite@latest . -- --template react
npm install
npm install react-router-dom axios
```

### 6.2 Create .env.local

```bash
cat > .env.local << 'EOF'
VITE_API_URL=http://localhost:8000
EOF
```

### 6.3 data/curriculum.js — API fetch with cache

```javascript
// frontend/src/data/curriculum.js
import axios from 'axios'

const API = import.meta.env.VITE_API_URL

// Session-level cache — fetch curriculum once per page load
let _curriculumCache = {}

export async function fetchDomains() {
  const res = await axios.get(`${API}/curriculum/`)
  return res.data
}

export async function fetchCurriculum(domain) {
  if (_curriculumCache[domain]) return _curriculumCache[domain]
  const res = await axios.get(`${API}/curriculum/${domain}`)
  _curriculumCache[domain] = res.data
  return res.data
}

/**
 * Returns all topics in a chapter as a flat array.
 * Handles both flat chapters and subchaptered chapters.
 */
export function getChapterTopics(chapter) {
  if (chapter.subchapters && chapter.subchapters.length > 0) {
    return chapter.subchapters.flatMap(sub => sub.topics)
  }
  return chapter.topics || []
}
```

### 6.4 hooks/useTopicState.js — LocalStorage

```javascript
// frontend/src/hooks/useTopicState.js
import { useState, useCallback } from 'react'

const STATES = ['not_started', 'learned', 'attempted']
const VALID_TRANSITIONS = {
  not_started: ['learned', 'attempted'],
  learned: ['attempted'],
  attempted: []   // terminal state
}

function getStoredState(topicId) {
  return localStorage.getItem(`ts_${topicId}`) || 'not_started'
}

function getStoredAnswer(topicId, questionIndex) {
  return localStorage.getItem(`ta_${topicId}_${questionIndex}`) || ''
}

function saveAnswer(topicId, questionIndex, value) {
  localStorage.setItem(`ta_${topicId}_${questionIndex}`, value)
}

export function useTopicState(topicId) {
  const [state, setState] = useState(() => getStoredState(topicId))

  const transition = useCallback((newState) => {
    const allowed = VALID_TRANSITIONS[state]
    if (!allowed.includes(newState)) {
      console.warn(`Invalid transition: ${state} → ${newState}`)
      return
    }
    localStorage.setItem(`ts_${topicId}`, newState)
    setState(newState)
  }, [topicId, state])

  return { state, transition }
}

export function useTopicAnswer(topicId, questionIndex) {
  const [answer, setAnswer] = useState(() => getStoredAnswer(topicId, questionIndex))

  const updateAnswer = useCallback((value) => {
    saveAnswer(topicId, questionIndex, value)
    setAnswer(value)
  }, [topicId, questionIndex])

  return { answer, updateAnswer }
}

// Used by chapter progress badges
export function getTopicStatesForChapter(chapter) {
  const topics = chapter.subchapters?.length > 0
    ? chapter.subchapters.flatMap(s => s.topics)
    : (chapter.topics || [])

  return topics.map(t => ({
    topic_id: t.topic_id,
    state: getStoredState(t.topic_id)
  }))
}
```

### 6.5 hooks/useQuestions.js — Fetch with polling

```javascript
// frontend/src/hooks/useQuestions.js
import { useState, useEffect, useRef } from 'react'
import axios from 'axios'

const API = import.meta.env.VITE_API_URL
const POLL_INTERVAL = 2000  // 2 seconds

export function useQuestions(topicId) {
  const [questions, setQuestions] = useState([])
  const [status, setStatus] = useState('idle')  // idle | loading | generating | ready | error
  const pollRef = useRef(null)

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  const fetchQuestions = async () => {
    setStatus('loading')
    try {
      const res = await axios.get(`${API}/questions/${topicId}`)
      if (res.data.status === 'ready') {
        setQuestions(res.data.questions)
        setStatus('ready')
        stopPolling()
      } else if (res.data.status === 'generating') {
        setStatus('generating')
        // Start polling if not already
        if (!pollRef.current) {
          pollRef.current = setInterval(async () => {
            try {
              const poll = await axios.get(`${API}/questions/${topicId}`)
              if (poll.data.status === 'ready') {
                setQuestions(poll.data.questions)
                setStatus('ready')
                stopPolling()
              }
            } catch {
              stopPolling()
              setStatus('error')
            }
          }, POLL_INTERVAL)
        }
      }
    } catch {
      setStatus('error')
    }
  }

  // Cleanup polling on unmount
  useEffect(() => () => stopPolling(), [])

  return { questions, status, fetchQuestions }
}
```

### 6.6 utils/prompts.js — Static prompt templates

```javascript
// frontend/src/utils/prompts.js

export function getUnderstandingPrompt(topicTitle, chapterTitle) {
  return `You are an expert ML engineer and teacher.

Explain "${topicTitle}" from the chapter "${chapterTitle}" in depth.

Cover:
1. Core concept — what it is and why it exists
2. How it works internally — the mechanism step by step
3. Mathematical intuition — key equations if applicable, explained in plain language
4. Common use cases — when and why you would use this
5. Edge cases and failure modes — when it breaks or underperforms
6. Comparison — how it differs from the closest alternatives
7. Interview angle — what interviewers typically want to hear about this topic

Be thorough but precise. Use examples. Assume the reader is a working ML engineer preparing for senior-level interviews.`
}

export function getEvalPrompt({ topicTitle, question, followUps, originalAnswer, userAnswer }) {
  return `SYSTEM:
You are a strict senior technical interviewer with 15 years of ML/AI experience. Evaluate the candidate's answer below. Be direct and specific. Do not be encouraging. Identify exactly what they covered well, what they missed entirely, and what was vague or technically imprecise.

TOPIC: ${topicTitle}

QUESTION:
${question}

FOLLOW-UP QUESTIONS (evaluate if the answer addresses these):
${followUps.map((f, i) => `${i + 1}. ${f}`).join('\n')}

REFERENCE ANSWER (ground truth — do not reveal this to the candidate):
${originalAnswer}

CANDIDATE'S ANSWER:
${userAnswer || '[No answer provided]'}

Evaluate across three dimensions:
- COVERED: What did the candidate get right?
- MISSED: What important points did they not address?
- VAGUE: What did they mention but not explain with sufficient precision?`
}
```

### 6.7 components/StatusBadge.jsx

```jsx
// frontend/src/components/StatusBadge.jsx
const BADGE_STYLES = {
  not_started: 'bg-gray-100 text-gray-500',
  learned: 'bg-blue-100 text-blue-700',
  attempted: 'bg-green-100 text-green-700'
}

const BADGE_LABELS = {
  not_started: 'Not Started',
  learned: 'Learned',
  attempted: 'Attempted'
}

export function StatusBadge({ state }) {
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${BADGE_STYLES[state]}`}>
      {BADGE_LABELS[state]}
    </span>
  )
}
```

### 6.8 components/CopyButton.jsx

```jsx
// frontend/src/components/CopyButton.jsx
import { useState } from 'react'
import { getEvalPrompt } from '../utils/prompts'

export function CopyButton({ topicTitle, question, followUps, originalAnswer, userAnswer, onCopied }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const text = getEvalPrompt({ topicTitle, question, followUps, originalAnswer, userAnswer })
    await navigator.clipboard.writeText(text)
    setCopied(true)
    onCopied?.()   // triggers state → attempted in parent
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      onClick={handleCopy}
      className="text-sm px-3 py-1.5 rounded border border-gray-300 hover:bg-gray-50 transition-colors"
    >
      {copied ? '✓ Copied' : 'Copy to Evaluate'}
    </button>
  )
}
```

### 6.9 components/QuestionPanel.jsx

```jsx
// frontend/src/components/QuestionPanel.jsx
import { useState } from 'react'
import { CopyButton } from './CopyButton'
import { useTopicAnswer } from '../hooks/useTopicState'

function QuestionCard({ topicId, topicTitle, question, index, onFirstCopy }) {
  const [showFollowUps, setShowFollowUps] = useState(false)
  const { answer, updateAnswer } = useTopicAnswer(topicId, index)
  const [copied, setCopied] = useState(false)

  const handleCopied = () => {
    if (!copied) {
      setCopied(true)
      onFirstCopy()
    }
  }

  return (
    <div className="border border-gray-200 rounded-lg p-4 space-y-3">
      <div className="flex justify-between items-start gap-4">
        <p className="font-medium text-gray-900">
          <span className="text-gray-400 mr-2">Q{index + 1}.</span>
          {question.question}
        </p>
        <CopyButton
          topicTitle={topicTitle}
          question={question.question}
          followUps={question.follow_ups}
          originalAnswer={question.answer}
          userAnswer={answer}
          onCopied={handleCopied}
        />
      </div>

      <button
        onClick={() => setShowFollowUps(!showFollowUps)}
        className="text-xs text-blue-600 hover:underline"
      >
        {showFollowUps ? 'Hide follow-ups' : 'Show follow-ups'}
      </button>

      {showFollowUps && (
        <ul className="text-sm text-gray-600 space-y-1 pl-4 border-l-2 border-gray-100">
          {question.follow_ups.map((fu, i) => (
            <li key={i}>↳ {fu}</li>
          ))}
        </ul>
      )}

      <textarea
        value={answer}
        onChange={(e) => updateAnswer(e.target.value)}
        placeholder="Type your answer here..."
        rows={4}
        className="w-full text-sm border border-gray-200 rounded p-2 resize-y focus:outline-none focus:border-blue-400"
      />
    </div>
  )
}

export function QuestionPanel({ topicId, topicTitle, questions, onFirstAttempt }) {
  const [hasTriggered, setHasTriggered] = useState(false)

  const handleFirstCopy = () => {
    if (!hasTriggered) {
      setHasTriggered(true)
      onFirstAttempt()
    }
  }

  return (
    <div className="space-y-4">
      {questions.map((q, i) => (
        <QuestionCard
          key={i}
          topicId={topicId}
          topicTitle={topicTitle}
          question={q}
          index={i}
          onFirstCopy={handleFirstCopy}
        />
      ))}
    </div>
  )
}
```

### 6.10 pages/Topic.jsx

```jsx
// frontend/src/pages/Topic.jsx
import { useParams, Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { fetchCurriculum, getChapterTopics } from '../data/curriculum'
import { useTopicState } from '../hooks/useTopicState'
import { useQuestions } from '../hooks/useQuestions'
import { StatusBadge } from '../components/StatusBadge'
import { QuestionPanel } from '../components/QuestionPanel'
import { getUnderstandingPrompt } from '../utils/prompts'

export function TopicPage() {
  const { topicId } = useParams()
  const [topicMeta, setTopicMeta] = useState(null)  // { title, chapterTitle }
  const { state, transition } = useTopicState(topicId)
  const { questions, status, fetchQuestions } = useQuestions(topicId)
  const [promptCopied, setPromptCopied] = useState(false)

  // Look up topic title and chapter from curriculum
  useEffect(() => {
    fetchCurriculum('ml').then(curriculum => {
      for (const chapter of curriculum.chapters) {
        const allTopics = getChapterTopics(chapter)
        const found = allTopics.find(t => t.topic_id === topicId)
        if (found) {
          setTopicMeta({ title: found.title, chapterTitle: chapter.title })
          return
        }
      }
    })
  }, [topicId])

  const handleCopyPrompt = async () => {
    if (!topicMeta) return
    const text = getUnderstandingPrompt(topicMeta.title, topicMeta.chapterTitle)
    await navigator.clipboard.writeText(text)
    setPromptCopied(true)
    setTimeout(() => setPromptCopied(false), 2000)
    if (state === 'not_started') transition('learned')
  }

  if (!topicMeta) return <div className="p-8">Loading...</div>

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{topicMeta.chapterTitle}</p>
          <h1 className="text-2xl font-bold text-gray-900">{topicMeta.title}</h1>
        </div>
        <StatusBadge state={state} />
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button
          onClick={handleCopyPrompt}
          className="px-4 py-2 text-sm border border-gray-300 rounded hover:bg-gray-50"
        >
          {promptCopied ? '✓ Copied' : 'Copy Understanding Prompt'}
        </button>

        {state === 'not_started' && (
          <button
            onClick={() => transition('learned')}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
          >
            Mark as Learned
          </button>
        )}

        {status === 'idle' && (
          <button
            onClick={fetchQuestions}
            className="px-4 py-2 text-sm bg-gray-900 text-white rounded hover:bg-gray-800"
          >
            Get Interview Questions
          </button>
        )}
      </div>

      {/* Question loading states */}
      {status === 'loading' && (
        <p className="text-sm text-gray-500">Checking cache...</p>
      )}
      {status === 'generating' && (
        <div className="text-sm text-gray-500 flex items-center gap-2">
          <span className="animate-spin">⟳</span>
          Generating questions with web search... this takes ~15 seconds
        </div>
      )}
      {status === 'error' && (
        <p className="text-sm text-red-500">Failed to generate questions. Try again.</p>
      )}

      {/* Questions */}
      {status === 'ready' && questions.length > 0 && (
        <QuestionPanel
          topicId={topicId}
          topicTitle={topicMeta.title}
          questions={questions}
          onFirstAttempt={() => transition('attempted')}
        />
      )}
    </div>
  )
}
```

### 6.11 pages/Home.jsx — Chapter/topic list

```jsx
// frontend/src/pages/Home.jsx
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCurriculum, getChapterTopics } from '../data/curriculum'
import { getTopicStatesForChapter } from '../hooks/useTopicState'
import { StatusBadge } from '../components/StatusBadge'

function ProgressBar({ chapter }) {
  const states = getTopicStatesForChapter(chapter)
  const total = states.length
  const attempted = states.filter(s => s.state === 'attempted').length
  const learned = states.filter(s => s.state === 'learned').length
  const pct = Math.round(((attempted + learned) / total) * 100)

  return (
    <div className="flex items-center gap-2 text-xs text-gray-500">
      <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className="h-full bg-green-500 rounded-full" style={{ width: `${pct}%` }} />
      </div>
      <span>{attempted}/{total} attempted</span>
    </div>
  )
}

function SubchapterGroup({ subchapter }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="ml-4 border-l border-gray-100 pl-3">
      <button
        onClick={() => setOpen(!open)}
        className="text-xs font-semibold text-gray-500 uppercase tracking-wide py-1"
      >
        {open ? '▾' : '▸'} {subchapter.title} ({subchapter.topics.length})
      </button>
      {open && (
        <div className="space-y-1 mt-1">
          {subchapter.topics.map(topic => (
            <TopicRow key={topic.topic_id} topic={topic} />
          ))}
        </div>
      )}
    </div>
  )
}

function TopicRow({ topic }) {
  const state = localStorage.getItem(`ts_${topic.topic_id}`) || 'not_started'
  return (
    <Link
      to={`/topic/${topic.topic_id}`}
      className="flex items-center justify-between px-3 py-2 rounded hover:bg-gray-50 text-sm text-gray-700"
    >
      <span>{topic.title}</span>
      <StatusBadge state={state} />
    </Link>
  )
}

function ChapterAccordion({ chapter }) {
  const [open, setOpen] = useState(false)
  const hasSubchapters = chapter.subchapters?.length > 0

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-4 py-3 bg-white hover:bg-gray-50"
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold text-gray-900 text-sm">{chapter.title}</span>
          <ProgressBar chapter={chapter} />
        </div>
        <span className="text-gray-400">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="border-t border-gray-100 py-2">
          {hasSubchapters
            ? chapter.subchapters.map(sub => (
                <SubchapterGroup key={sub.subchapter_id} subchapter={sub} />
              ))
            : chapter.topics.map(topic => (
                <TopicRow key={topic.topic_id} topic={topic} />
              ))
          }
        </div>
      )}
    </div>
  )
}

export function HomePage() {
  const [curriculum, setCurriculum] = useState(null)

  useEffect(() => {
    fetchCurriculum('ml').then(setCurriculum)
  }, [])

  if (!curriculum) return <div className="p-8">Loading curriculum...</div>

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">ML Interview Prep</h1>
      <p className="text-gray-500 mb-8">{curriculum.chapters.length} chapters · 906 topics</p>
      <div className="space-y-3">
        {curriculum.chapters.map(ch => (
          <ChapterAccordion key={ch.chapter_id} chapter={ch} />
        ))}
      </div>
    </div>
  )
}
```

### 6.12 App.jsx — Router setup

```jsx
// frontend/src/App.jsx
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { HomePage } from './pages/Home'
import { TopicPage } from './pages/Topic'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/topic/:topicId" element={<TopicPage />} />
      </Routes>
    </BrowserRouter>
  )
}
```

### 6.13 Install Tailwind

```bash
cd frontend
npm install -D tailwindcss postcss autoprefixer
npx tailwindcss init -p
```

Update `tailwind.config.js`:
```js
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: { extend: {} },
  plugins: [],
}
```

Add to `src/index.css`:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

### 6.14 Run frontend locally

```bash
cd frontend
npm run dev
```

Visit `http://localhost:5173` — you should see the chapter list.

---

## 7. LocalStorage State Layer

### How data is stored

Every key is prefixed to avoid collisions with other sites.

| Key pattern | Value | Example |
|---|---|---|
| `ts_{topic_id}` | `not_started` \| `learned` \| `attempted` | `ts_ml-fundamentals-supervised-learning` |
| `ta_{topic_id}_{index}` | string (user's typed answer) | `ta_ml-fundamentals-supervised-learning_0` |

### State transition rules

```
not_started → learned     (click "Mark as Learned")
not_started → attempted   (click "Copy to Evaluate" for first time)
learned     → attempted   (click "Copy to Evaluate" for first time)
attempted   → (locked)    (no further transitions)
```

### Storage estimate

906 topics × ~50 chars per state key = ~45KB for states  
906 topics × 10 questions × ~200 chars answer = ~1.8MB max (if user answers everything)  
Total worst case: ~2MB — well within the 5MB LocalStorage limit.

---

## 8. Deploy Backend to Render.com

### 8.1 Create render.yaml

```yaml
# backend/render.yaml
services:
  - type: web
    name: interview-prep-api
    runtime: python
    buildCommand: pip install -r requirements.txt
    startCommand: uvicorn app.main:app --host 0.0.0.0 --port $PORT
    envVars:
      - key: MONGO_URI
        sync: false   # set manually in dashboard
      - key: GROQ_API_KEY
        sync: false   # set manually in dashboard
```

### 8.2 Deploy steps

1. Go to render.com → New → Web Service
2. Connect your GitHub repo
3. Select the `backend/` directory as root
4. Settings:
   - **Runtime:** Python 3
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Add environment variables:
   - `MONGO_URI` → your Atlas connection string
   - `GROQ_API_KEY` → your Groq key
6. Click **Create Web Service**
7. Wait for deploy (~3 minutes)
8. Note your URL: `https://interview-prep-api.onrender.com`

### 8.3 Update CORS in main.py

```python
allow_origins=[
    "http://localhost:5173",
    "https://your-actual-app.vercel.app"   # update after Vercel deploy
]
```

### 8.4 Handle cold starts (optional but recommended)

Render free tier spins down after 15 minutes of inactivity. First request after sleep takes ~30 seconds.

Fix with UptimeRobot (free):
1. Go to uptimerobot.com → Add New Monitor
2. Type: HTTP(s)
3. URL: `https://interview-prep-api.onrender.com/health`
4. Monitoring interval: 14 minutes
5. This keeps the server warm

---

## 9. Deploy Frontend to Vercel

### 9.1 Deploy steps

1. Go to vercel.com → Add New Project
2. Import your GitHub repo
3. Set **Root Directory** to `frontend`
4. Framework preset: **Vite** (auto-detected)
5. Add environment variable:
   - `VITE_API_URL` → `https://interview-prep-api.onrender.com`
6. Click **Deploy**
7. Note your URL: `https://interview-prep-xxxxx.vercel.app`

### 9.2 Update backend CORS

Go back to `backend/app/main.py`, update the `allow_origins` list with your real Vercel URL, push, and Render will auto-redeploy.

### 9.3 Custom domain (optional)

In Vercel → Settings → Domains → add your domain if you have one.

---

## 10. End-to-End Testing Checklist

### Backend tests (run against deployed Render URL)

```bash
BASE=https://interview-prep-api.onrender.com

# Health check
curl $BASE/health

# Get domains (should return ML)
curl $BASE/curriculum/

# Get ML curriculum (should return 20 chapters)
curl $BASE/curriculum/ml | python3 -m json.tool | head -50

# Trigger question generation (first call → generating)
curl $BASE/questions/ml-fundamentals-supervised-learning

# Poll until ready (run a few seconds later)
curl $BASE/questions/ml-fundamentals-supervised-learning

# Test a subchaptered topic
curl $BASE/questions/ml-vision-core-vision-cnns

# Test invalid topic (should 404)
curl $BASE/questions/fake-topic-id
```

### Frontend tests (manual)

- [ ] Home page loads and shows 20 chapters
- [ ] Chapters without subchapters show topics directly
- [ ] Chapters with subchapters (Vision, Speech/Audio, Evaluation Metrics, Frontier Models) show subchapter groups
- [ ] Subchapter groups expand/collapse
- [ ] Clicking a topic navigates to topic page
- [ ] "Copy Understanding Prompt" copies text and marks topic as learned
- [ ] "Get Interview Questions" button triggers loading state
- [ ] Loading spinner shows while generating
- [ ] Questions appear after generation (or from cache on second visit)
- [ ] Typing in answer boxes persists after page refresh (LocalStorage)
- [ ] "Copy to Evaluate" copies formatted eval text
- [ ] First "Copy to Evaluate" click marks topic as attempted
- [ ] Attempted topics show green badge on home page
- [ ] Progress bar updates on chapter after attempting topics
- [ ] Visiting same topic again loads questions instantly from cache

### Race condition test

Open the same uncached topic in two browser tabs simultaneously. Both should show "generating" and eventually show the same questions. Check MongoDB — only one document for that topic_id.

---

## 11. Subchapter Handling Reference

These 4 chapters have subchapters. Everything else is flat.

| Chapter | Subchapters | Total Topics |
|---|---|---|
| Vision | Core Vision, Object Detection, Segmentation, Image Generation, Multimodal Vision, OCR/Document AI, Video Understanding, 3D Vision, Advanced Vision Topics | 131 |
| Speech / Audio | Core Speech, Frontier Speech Models, Voice Generation/Cloning, Audio Understanding, Music AI, Speech Agents/Realtime AI, Audio Representation Learning, Advanced Speech Topics | 101 |
| Evaluation Metrics | Retrieval, Ranking, NLP/LLM, RAG, Vision, Speech, Safety/Agent | 59 |
| Frontier Models & Architectures | Encoder-Only, Decoder-Only, Encoder-Decoder, Sparse/MoE, Long-Context, State Space, Multimodal, Diffusion/Generative, Speech Models, Embedding Models | 72 |

### The one rule that governs everything

```
if chapter.subchapters.length > 0:
    chapter.topics is always []
    all topics live inside subchapters[].topics[]
else:
    chapter.topics has all the topics
    chapter.subchapters is always []
```

Apply this check everywhere:
- Backend topic lookup (`_get_chapter_and_topic`)
- Frontend sidebar rendering (`ChapterAccordion`)
- Frontend progress counting (`getTopicStatesForChapter`)
- Frontend topic metadata lookup (`TopicPage` useEffect)

---

## Phase Summary

| Phase | What gets built | Est. time |
|---|---|---|
| Phase 1 | MongoDB setup + data insert | 30 min |
| Phase 2 | FastAPI backend + local test | 2 hours |
| Phase 3 | Groq integration + test | 30 min |
| Phase 4 | React frontend + all components | 3 hours |
| Phase 5 | LocalStorage state layer | 30 min |
| Phase 6 | Deploy backend to Render | 30 min |
| Phase 7 | Deploy frontend to Vercel | 20 min |
| Phase 8 | End-to-end testing | 30 min |
| **Total** | | **~8 hours** |

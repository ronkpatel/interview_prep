import os
import json
import re
import time
from groq import Groq, RateLimitError
from dotenv import load_dotenv

load_dotenv()

client = Groq(api_key=os.getenv("GROQ_API_KEY"))

SYSTEM_PROMPT = """You are a senior technical interviewer specialising in software engineering, ML/AI, and system design. For the given topic, generate exactly 10 interview questions.

Return ONLY a valid JSON array — no markdown, no explanation, no preamble. Start with [ and end with ].

Each element must follow this exact structure:
{
  "question": "<interview question>",
  "answer": "<ideal concise answer, 2-4 sentences, as a candidate would say it in an interview>",
  "follow_ups": [
    {
      "question": "<follow-up question 1>",
      "answer": "<ideal concise answer to follow-up 1>"
    },
    {
      "question": "<follow-up question 2>",
      "answer": "<ideal concise answer to follow-up 2>"
    },
    {
      "question": "<follow-up question 3>",
      "answer": "<ideal concise answer to follow-up 3>"
    }
  ]
}

Rules:
- Exactly 10 questions in the array
- Exactly 3 follow_ups per question, each with both question and answer
- Answers must be concise and technically accurate
- Cover the full breadth of the topic"""


def _sanity_check(questions: list) -> None:
    """Full structural and content validation before caching."""
    if not isinstance(questions, list):
        raise ValueError(f"Expected list, got {type(questions).__name__}")
    if len(questions) != 10:
        raise ValueError(f"Expected 10 questions, got {len(questions)}")

    for i, q in enumerate(questions):
        p = f"Q{i+1}"
        for key in ("question", "answer", "follow_ups"):
            if key not in q:
                raise ValueError(f"{p}: missing key '{key}'")
        if not isinstance(q["question"], str) or len(q["question"].strip()) < 10:
            raise ValueError(f"{p}: question too short or wrong type")
        if not isinstance(q["answer"], str) or len(q["answer"].strip()) < 30:
            raise ValueError(f"{p}: answer too short or wrong type")
        if not isinstance(q["follow_ups"], list) or len(q["follow_ups"]) != 3:
            raise ValueError(f"{p}: must have exactly 3 follow_ups")

        for j, fu in enumerate(q["follow_ups"]):
            fp = f"{p} FU{j+1}"
            if not isinstance(fu, dict):
                raise ValueError(f"{fp}: follow-up must be an object with question+answer")
            if "question" not in fu or not fu["question"].strip():
                raise ValueError(f"{fp}: missing or empty 'question'")
            if "answer" not in fu or not fu["answer"].strip():
                raise ValueError(f"{fp}: missing or empty 'answer'")

    print(f"[SANITY] All 10 questions + 30 follow-ups validated OK")


def _parse_raw(raw: str) -> list:
    raw = re.sub(r"^```json\s*", "", raw.strip())
    raw = re.sub(r"^```\s*", "", raw)
    raw = re.sub(r"\s*```$", "", raw)
    return json.loads(raw.strip())


def generate_questions(topic_title: str, chapter_title: str, max_retries: int = 3) -> list:
    """
    Calls groq/compound with web search enabled.
    Streams the response, validates fully, returns only on success.
    """
    user_prompt = (
        f'Topic: "{topic_title}"\n'
        f'Chapter: "{chapter_title}"\n\n'
        f'Generate 10 interview questions covering this topic completely. '
        f'Use web search to ensure questions reflect current best practices. '
        f'Return the JSON array only.'
    )

    last_error = None

    for attempt in range(1, max_retries + 1):
        try:
            print(f"[GROQ] Attempt {attempt}/{max_retries} — {topic_title}")

            completion = client.chat.completions.create(
                model="groq/compound",
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user",   "content": user_prompt}
                ],
                temperature=0.17,
                max_completion_tokens=7831,
                top_p=1,
                stream=True,
                stop=None,
                compound_custom={"tools": {"enabled_tools": ["web_search"]}}
            )

            # Collect streamed chunks
            raw = ""
            for chunk in completion:
                raw += chunk.choices[0].delta.content or ""

            print(f"[GROQ] Received {len(raw)} chars, parsing...")

            questions = _parse_raw(raw)
            _sanity_check(questions)

            print(f"[GROQ] Success — caching {len(questions)} questions")
            return questions

        except RateLimitError as e:
            last_error = e
            wait = 25 * attempt
            print(f"[GROQ] Rate limited (attempt {attempt}). Waiting {wait}s...")
            time.sleep(wait)

        except (json.JSONDecodeError, ValueError) as e:
            last_error = e
            print(f"[GROQ] Parse/validation error (attempt {attempt}): {e}")
            if attempt < max_retries:
                time.sleep(5)

        except Exception as e:
            print(f"[GROQ] Non-retriable error: {e}")
            raise

    raise RuntimeError(
        f"Failed after {max_retries} attempts for '{topic_title}'. Last: {last_error}"
    )

"""
Run this once to verify your Groq integration works before deploying.

Usage:
  cd backend
  source venv/bin/activate
  python test_groq.py
"""
import sys
sys.path.insert(0, '.')
from app.services.groq_service import generate_questions

print("Testing Groq connection...")
questions = generate_questions("Linear Regression", "Classical Machine Learning")
print(f"\nGenerated {len(questions)} questions\n")
for i, q in enumerate(questions, 1):
    print(f"Q{i}: {q['question']}")
    print(f"  A: {q['answer'][:120]}...")
    print(f"  FU: {q['follow_ups']}\n")
print("Groq integration OK!")

import re
from typing import Any, Dict, List


def evaluate_interview_answer(
    question_text: str,
    category: str,
    expected_concepts: List[str],
    answer_text: str,
) -> Dict[str, Any]:
    cleaned = answer_text.strip()
    words = re.findall(r"\b\w+\b", cleaned)
    word_count = len(words)
    lower = cleaned.lower()

    if word_count < 8:
        return {
            "relevance_score": 15.0,
            "technical_accuracy_score": 10.0,
            "clarity_score": 20.0,
            "completeness_score": 10.0,
            "overall_score": 13.8,
            "matched_concepts": [],
            "missing_concepts": expected_concepts,
            "suggestions": [
                "Your answer is too brief to evaluate meaningfully. Aim for 60–180 words.",
                "Explain the core mechanism, a concrete example, and trade-offs.",
            ],
            "disclaimer": "AI practice guidance only — not an official employer assessment.",
        }

    # Concept overlap for technical accuracy & relevance
    matched = [c for c in expected_concepts if c.lower() in lower]
    missing = [c for c in expected_concepts if c.lower() not in lower]

    concept_ratio = (len(matched) / len(expected_concepts)) if expected_concepts else 0.65

    # Check question keyword overlap
    q_tokens = {w for w in re.findall(r"\b[a-z]{4,}\b", question_text.lower())}
    a_tokens = {w for w in re.findall(r"\b[a-z]{4,}\b", lower)}
    q_overlap = (len(q_tokens & a_tokens) / max(1, len(q_tokens))) if q_tokens else 0.5

    relevance = round(min(100.0, 40.0 + q_overlap * 40.0 + concept_ratio * 20.0), 1)
    technical_accuracy = round(min(100.0, 25.0 + concept_ratio * 75.0), 1)

    # Clarity: sentence structure & transitional reasoning markers
    sentences = [s.strip() for s in re.split(r"[.!?]+", cleaned) if len(s.strip().split()) >= 3]
    reasoning_markers = ["because", "therefore", "for example", "however", "trade-off", "first", "then", "result"]
    marker_hits = sum(1 for m in reasoning_markers if m in lower)
    clarity = round(min(100.0, 45.0 + min(30.0, len(sentences) * 8.0) + min(25.0, marker_hits * 8.0)), 1)

    # Completeness: depth & edge-case or outcome coverage
    if 50 <= word_count <= 220:
        length_score = 55.0
    elif 25 <= word_count < 50:
        length_score = 35.0
    elif word_count > 220:
        length_score = 48.0
    else:
        length_score = 20.0
    completeness = round(min(100.0, length_score + concept_ratio * 45.0), 1)

    overall = round((relevance * 0.25 + technical_accuracy * 0.35 + clarity * 0.20 + completeness * 0.20), 1)

    suggestions: List[str] = []
    if missing:
        suggestions.append(f"Explicitly address missing key concepts: {', '.join(missing[:4])}.")
    if word_count < 45:
        suggestions.append("Expand with a concrete implementation or project example to demonstrate applied depth.")
    if marker_hits == 0:
        if category.lower() == "hr":
            suggestions.append("Structure your response using STAR (Situation, Task, Action, measurable Result).")
        else:
            suggestions.append("Discuss trade-offs, failure modes, or time/space complexity to strengthen technical depth.")
    if not suggestions:
        suggestions.append("Strong structured response. Practice delivering this concisely in under 90 seconds.")

    return {
        "relevance_score": relevance,
        "technical_accuracy_score": technical_accuracy,
        "clarity_score": clarity,
        "completeness_score": completeness,
        "overall_score": overall,
        "matched_concepts": matched,
        "missing_concepts": missing,
        "suggestions": suggestions,
        "disclaimer": "AI practice guidance only — not an official employer assessment.",
    }

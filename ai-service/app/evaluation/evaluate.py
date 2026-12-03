"""
Reproducible AI Model Evaluation Pipeline for CareerPilot AI.
Measures:
  1. Resume field extraction accuracy on synthetic labelled resumes.
  2. Skill extraction Precision, Recall, and F1-score.
  3. Job matching Precision@K, Recall@K, and NDCG@K against human-reviewed relevance ground truth.
  4. Interview rubric evaluator consistency checks.
"""
import math
from typing import Any, Dict, List
from app.services.resume_parser import parse_resume_text
from app.services.skill_taxonomy import extract_skills_from_text
from app.services.matching_engine import score_candidate_job_match
from app.services.interview_evaluator import evaluate_interview_answer

LABELLED_RESUMES: List[Dict[str, Any]] = [
    {
        "id": "res_1",
        "text": (
            "Aarav Sharma\n"
            "aarav.sharma@example.edu | +91 9876543210 | https://github.com/aaravsharma\n"
            "Education\n"
            "B.Tech Computer Science and Engineering, NIT Pune (2022 - 2026)\n"
            "Technical Skills\n"
            "Python, TypeScript, React, Node.js, PostgreSQL, Docker, FastAPI, Scikit-learn\n"
            "Projects\n"
            "Built CareerPilot matching engine using Python and TF-IDF embeddings.\n"
            "Internships\n"
            "Software Engineering Intern at FinStack Systems (May 2025 - Jul 2025)\n"
        ),
        "expected_fields": {
            "name": "Aarav Sharma",
            "email": "aarav.sharma@example.edu",
            "has_education": True,
            "has_projects": True,
            "has_internships": True,
        },
        "expected_skills": ["Python", "TypeScript", "React", "Node.js", "PostgreSQL", "Docker", "FastAPI", "Scikit-learn"],
    },
    {
        "id": "res_2",
        "text": (
            "Priya Nair\n"
            "priya.nair@example.org | https://linkedin.com/in/priyanair\n"
            "Education\n"
            "M.Sc Data Science, University of Mumbai\n"
            "Skills\n"
            "Python, Pandas, NumPy, PyTorch, NLP, SQL, Power BI, Machine Learning\n"
            "Work Experience\n"
            "Junior Data Analyst at RetailMetrics Corp (2024 - 2026) - Improved forecast accuracy by 14%.\n"
            "Certifications\n"
            "AWS Certified Cloud Practitioner\n"
        ),
        "expected_fields": {
            "name": "Priya Nair",
            "email": "priya.nair@example.org",
            "has_education": True,
            "has_work_experience": True,
            "has_certifications": True,
        },
        "expected_skills": ["Python", "Pandas", "NumPy", "PyTorch", "NLP", "SQL", "Power BI", "Machine Learning", "AWS"],
    },
]

MATCHING_BENCHMARK = {
    "candidate": {
        "headline": "Full-Stack & ML Engineer",
        "skills": ["Python", "TypeScript", "React", "Node.js", "PostgreSQL", "Docker", "FastAPI", "Machine Learning"],
        "education": "B.Tech Computer Science",
        "experience_years": 1.5,
        "resume_text": (
            "Built scalable React TypeScript dashboards, Node.js Express APIs, PostgreSQL schemas, "
            "and Python FastAPI machine learning microservices in Docker."
        ),
    },
    "jobs": [
        {
            "id": "job_relevant_1",
            "title": "Junior Full-Stack Engineer (React & Node.js)",
            "description": "Develop TypeScript React interfaces and Node.js PostgreSQL REST APIs in Docker.",
            "required_skills": ["React", "TypeScript", "Node.js", "PostgreSQL"],
            "preferred_skills": ["Docker", "REST APIs"],
            "min_experience_years": 1,
            "education_requirement": "Bachelor's in Computer Science",
            "relevance_grade": 3,
        },
        {
            "id": "job_relevant_2",
            "title": "Applied ML & Python Backend Engineer",
            "description": "Build FastAPI services and machine learning ranking pipelines in Python.",
            "required_skills": ["Python", "FastAPI", "Machine Learning", "Docker"],
            "preferred_skills": ["PostgreSQL"],
            "min_experience_years": 1,
            "education_requirement": "Bachelor's in Computer Science",
            "relevance_grade": 3,
        },
        {
            "id": "job_partial_3",
            "title": "Cloud DevOps Engineer",
            "description": "Manage Kubernetes clusters, Terraform infrastructure, and CI/CD pipelines on AWS.",
            "required_skills": ["Kubernetes", "AWS", "CI/CD", "Linux", "Docker"],
            "preferred_skills": ["Python"],
            "min_experience_years": 3,
            "education_requirement": "Bachelor's in Engineering",
            "relevance_grade": 1,
        },
        {
            "id": "job_irrelevant_4",
            "title": "Embedded Firmware C++ Engineer",
            "description": "Low-level RTOS driver development in C and C++ for automotive microcontrollers.",
            "required_skills": ["C", "C++", "Linux"],
            "preferred_skills": ["System Design"],
            "min_experience_years": 4,
            "education_requirement": "Bachelor's in Electronics",
            "relevance_grade": 0,
        },
    ],
}


def run_full_evaluation() -> Dict[str, Any]:
    # 1. Resume Extraction Evaluation
    field_total = 0
    field_correct = 0
    tp = fp = fn = 0

    for sample in LABELLED_RESUMES:
        parsed = parse_resume_text(sample["text"])
        exp = sample["expected_fields"]

        checks = [
            parsed["name"] == exp["name"],
            parsed["contact"]["email"] == exp["email"],
            bool(parsed["education"]) == exp.get("has_education", False),
            bool(parsed["projects"]) == exp.get("has_projects", False) if "has_projects" in exp else True,
            bool(parsed["internships"]) == exp.get("has_internships", False) if "has_internships" in exp else True,
            bool(parsed["work_experience"]) == exp.get("has_work_experience", False) if "has_work_experience" in exp else True,
            bool(parsed["certifications"]) == exp.get("has_certifications", False) if "has_certifications" in exp else True,
        ]
        field_total += len(checks)
        field_correct += sum(1 for c in checks if c)

        predicted_skills = set(extract_skills_from_text(sample["text"])["technical_skills"])
        expected_skills = set(sample["expected_skills"])
        tp += len(predicted_skills & expected_skills)
        fp += len(predicted_skills - expected_skills)
        fn += len(expected_skills - predicted_skills)

    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    # 2. Job Matching Evaluation (Precision@2, Recall@2, NDCG@4)
    cand = MATCHING_BENCHMARK["candidate"]
    jobs = MATCHING_BENCHMARK["jobs"]
    corpus = [j["description"] for j in jobs]
    scored = []
    for job in jobs:
        res = score_candidate_job_match(cand, job, corpus=corpus)
        scored.append({**res, "relevance_grade": job["relevance_grade"], "title": job["title"]})

    scored.sort(key=lambda x: x["match_score"], reverse=True)
    k = 2
    top_k = scored[:k]
    total_relevant = sum(1 for j in jobs if j["relevance_grade"] >= 2)
    relevant_in_top_k = sum(1 for j in top_k if j["relevance_grade"] >= 2)
    precision_at_k = relevant_in_top_k / k
    recall_at_k = relevant_in_top_k / total_relevant if total_relevant else 0.0

    def dcg(items: List[Dict[str, Any]]) -> float:
        return sum((2 ** item["relevance_grade"] - 1) / math.log2(idx + 2) for idx, item in enumerate(items))

    ideal = sorted(scored, key=lambda x: x["relevance_grade"], reverse=True)
    ndcg = dcg(scored) / dcg(ideal) if dcg(ideal) > 0 else 0.0

    # 3. Interview Rubric Consistency Check
    strong_ans = evaluate_interview_answer(
        "Explain how JWT authentication and refresh token rotation work together.",
        "Technical",
        ["JWT", "access token", "refresh token", "rotation", "HttpOnly"],
        (
            "A short-lived JWT access token authorizes API requests cleanly, while an HttpOnly refresh token "
            "issues new tokens. With refresh token rotation, each refresh invalidates the prior token in the "
            "database so reuse triggers immediate revocation. This balances stateless speed with revocation security."
        ),
    )
    weak_ans = evaluate_interview_answer(
        "Explain how JWT authentication and refresh token rotation work together.",
        "Technical",
        ["JWT", "access token", "refresh token", "rotation", "HttpOnly"],
        "It uses a token to log in.",
    )

    return {
        "resume_extraction": {
            "sample_count": len(LABELLED_RESUMES),
            "field_accuracy": round(field_correct / field_total, 4),
        },
        "skill_extraction": {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "true_positives": tp,
            "false_positives": fp,
            "false_negatives": fn,
        },
        "job_matching": {
            "precision_at_2": round(precision_at_k, 4),
            "recall_at_2": round(recall_at_k, 4),
            "ndcg_at_4": round(ndcg, 4),
            "ranked_examples": [
                {
                    "job_id": item["job_id"],
                    "title": item["title"],
                    "match_score": item["match_score"],
                    "human_relevance_grade": item["relevance_grade"],
                }
                for item in scored
            ],
        },
        "interview_rubric_consistency": {
            "strong_answer_score": strong_ans["overall_score"],
            "weak_answer_score": weak_ans["overall_score"],
            "monotonic_separation": strong_ans["overall_score"] > weak_ans["overall_score"],
        },
        "limitations": [
            "Evaluation uses a synthetic controlled benchmark of B.Tech/junior engineering profiles and curated skill aliases.",
            "In restricted environments without Sentence Transformers weights, semantic similarity uses TF-IDF n-gram cosine similarity.",
            "Real-world generalization requires continuous human-in-the-loop relevance labelling across diverse industries.",
        ],
    }

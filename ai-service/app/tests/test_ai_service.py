import io
import os
import sys
import unittest
import zipfile

AI_SERVICE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
if AI_SERVICE_ROOT not in sys.path:
    sys.path.insert(0, AI_SERVICE_ROOT)

from app.services.resume_parser import (
    analyze_resume,
    extract_text_from_docx_bytes,
    parse_resume_text,
)
from app.services.matching_engine import score_candidate_job_match
from app.services.skill_gap_analyzer import analyze_skill_gap
from app.services.interview_evaluator import evaluate_interview_answer
from app.evaluation.evaluate import run_full_evaluation


def build_minimal_docx(paragraphs):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        body = "".join(f"<w:p><w:r><w:t>{p}</w:t></w:r></w:p>" for p in paragraphs)
        doc_xml = (
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            f"<w:body>{body}</w:body></w:document>"
        )
        zf.writestr("word/document.xml", doc_xml)
    return buf.getvalue()


class TestCareerPilotAI(unittest.TestCase):
    def test_docx_extraction_and_parsing(self):
        docx_bytes = build_minimal_docx([
            "Rohan Verma",
            "rohan@example.com | +91 9123456789",
            "Education",
            "B.Tech Computer Science, 2026",
            "Technical Skills",
            "Python, React, TypeScript, PostgreSQL, Docker",
            "Projects",
            "Engineered distributed task queue reducing job latency by 35%.",
        ])
        text = extract_text_from_docx_bytes(docx_bytes)
        parsed = parse_resume_text(text)
        self.assertEqual(parsed["name"], "Rohan Verma")
        self.assertEqual(parsed["contact"]["email"], "rohan@example.com")
        self.assertIn("Python", parsed["technical_skills"])
        self.assertIn("PostgreSQL", parsed["technical_skills"])

    def test_resume_analysis_rubric_and_keywords(self):
        parsed = parse_resume_text(
            "Ananya Kulkarni\nananya@example.com\nEducation\nB.Tech CSE\n"
            "Skills\nPython, React, PostgreSQL, Docker, FastAPI, TypeScript\n"
            "Projects\nBuilt REST APIs improving response time by 40%.\n"
            "Internships\nBackend Intern at CloudScale"
        )
        result = analyze_resume(parsed, target_keywords=["Python", "Docker", "Kubernetes"])
        self.assertGreaterEqual(result["overall_score"], 50)
        self.assertIn("Kubernetes", result["keyword_coverage"]["missing_keywords"])
        self.assertIn("Python", result["keyword_coverage"]["matched_keywords"])

    def test_job_matching_ranking(self):
        cand = {
            "skills": ["React", "TypeScript", "Node.js", "PostgreSQL"],
            "education": "B.Tech Computer Science",
            "experience_years": 2,
            "resume_text": "Full stack TypeScript React Node.js PostgreSQL engineer.",
        }
        good_job = {
            "id": "j1",
            "title": "Full-Stack TypeScript Engineer",
            "description": "Build React and Node.js applications backed by PostgreSQL.",
            "required_skills": ["React", "TypeScript", "Node.js", "PostgreSQL"],
            "preferred_skills": [],
            "min_experience_years": 1,
            "education_requirement": "Bachelor",
        }
        poor_job = {
            "id": "j2",
            "title": "Embedded Firmware Engineer",
            "description": "Develop microcontroller drivers in C and C++.",
            "required_skills": ["C", "C++"],
            "preferred_skills": [],
            "min_experience_years": 5,
            "education_requirement": "Master",
        }
        m1 = score_candidate_job_match(cand, good_job)
        m2 = score_candidate_job_match(cand, poor_job)
        self.assertGreater(m1["match_score"], m2["match_score"])
        self.assertEqual(m1["missing_required_skills"], [])

    def test_skill_gap_roadmap(self):
        gap = analyze_skill_gap(
            candidate_skills=["Python", "SQL"],
            required_skills=["Python", "FastAPI", "Docker"],
            preferred_skills=["Redis"],
            target_role="Backend Engineer",
        )
        self.assertIn("FastAPI", gap["missing_required_skills"])
        self.assertIn("Docker", gap["missing_required_skills"])
        self.assertEqual(gap["roadmap_items"][0]["status"], "not_started")

    def test_interview_evaluator_consistency(self):
        report = run_full_evaluation()
        self.assertGreaterEqual(report["skill_extraction"]["f1_score"], 0.9)
        self.assertTrue(report["interview_rubric_consistency"]["monotonic_separation"])
        self.assertGreaterEqual(report["job_matching"]["ndcg_at_4"], 0.9)


if __name__ == "__main__":
    unittest.main()

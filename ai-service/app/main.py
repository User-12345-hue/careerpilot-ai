import base64
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict

# Ensure ai-service directory is on sys.path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
AI_SERVICE_ROOT = os.path.dirname(CURRENT_DIR)
if AI_SERVICE_ROOT not in sys.path:
    sys.path.insert(0, AI_SERVICE_ROOT)

from app.core.config import settings
from app.services.resume_parser import (
    analyze_resume,
    extract_text_from_docx_bytes,
    extract_text_from_pdf_bytes,
    parse_resume_text,
)
from app.services.matching_engine import score_candidate_job_match
from app.services.skill_gap_analyzer import analyze_skill_gap
from app.services.interview_evaluator import evaluate_interview_answer
from app.evaluation.evaluate import run_full_evaluation


def handle_parse_resume(payload: Dict[str, Any]) -> Dict[str, Any]:
    raw_text = payload.get("raw_text", "")
    file_b64 = payload.get("file_base64")
    file_type = (payload.get("file_type") or "").lower()

    if file_b64 and not raw_text:
        data = base64.b64decode(file_b64)
        if "pdf" in file_type or payload.get("filename", "").lower().endswith(".pdf"):
            raw_text = extract_text_from_pdf_bytes(data)
        elif "word" in file_type or "docx" in file_type or payload.get("filename", "").lower().endswith(".docx"):
            raw_text = extract_text_from_docx_bytes(data)
        else:
            raw_text = data.decode("utf-8", errors="ignore")

    if not raw_text or not raw_text.strip():
        raise ValueError("Unable to extract readable text from the uploaded resume.")

    parsed = parse_resume_text(raw_text)
    return {"parsed": parsed, "model_version": settings.MODEL_VERSION}


def handle_analyze_resume(payload: Dict[str, Any]) -> Dict[str, Any]:
    parsed = payload.get("parsed")
    if not parsed:
        raw_text = payload.get("raw_text", "")
        parsed = parse_resume_text(raw_text)
    target_keywords = payload.get("target_keywords")
    analysis = analyze_resume(parsed, target_keywords)
    return {"analysis": analysis, "parsed": parsed, "model_version": settings.MODEL_VERSION}


def handle_match_jobs(payload: Dict[str, Any]) -> Dict[str, Any]:
    candidate = payload.get("candidate", {})
    jobs = payload.get("jobs", [])
    weights = payload.get("weights")
    corpus = [f"{j.get('title', '')} {j.get('description', '')}" for j in jobs]
    results = [score_candidate_job_match(candidate, job, weights=weights, corpus=corpus) for job in jobs]
    results.sort(key=lambda r: r["match_score"], reverse=True)
    return {"matches": results, "model_version": settings.MODEL_VERSION}


def handle_skill_gap(payload: Dict[str, Any]) -> Dict[str, Any]:
    return analyze_skill_gap(
        candidate_skills=payload.get("candidate_skills", []),
        required_skills=payload.get("required_skills", []),
        preferred_skills=payload.get("preferred_skills", []),
        target_role=payload.get("target_role", "Target Role"),
    )


def handle_evaluate_interview(payload: Dict[str, Any]) -> Dict[str, Any]:
    return evaluate_interview_answer(
        question_text=payload.get("question_text", ""),
        category=payload.get("category", "Technical"),
        expected_concepts=payload.get("expected_concepts", []),
        answer_text=payload.get("answer_text", ""),
    )


def create_fastapi_app():
    from fastapi import FastAPI, HTTPException  # type: ignore
    from pydantic import BaseModel  # type: ignore

    app = FastAPI(title="CareerPilot AI ML Microservice", version=settings.MODEL_VERSION)

    class DictPayload(BaseModel):
        model_config = {"extra": "allow"}

    @app.get("/health")
    def health():
        return {"status": "ok", "engine": "fastapi", "model_version": settings.MODEL_VERSION}

    @app.post("/parse-resume")
    def parse_resume_ep(body: Dict[str, Any]):
        try:
            return handle_parse_resume(body)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @app.post("/analyze-resume")
    def analyze_resume_ep(body: Dict[str, Any]):
        return handle_analyze_resume(body)

    @app.post("/match-jobs")
    def match_jobs_ep(body: Dict[str, Any]):
        return handle_match_jobs(body)

    @app.post("/skill-gap")
    def skill_gap_ep(body: Dict[str, Any]):
        return handle_skill_gap(body)

    @app.post("/evaluate-interview")
    def evaluate_interview_ep(body: Dict[str, Any]):
        return handle_evaluate_interview(body)

    @app.get("/evaluate-benchmark")
    def benchmark_ep():
        return run_full_evaluation()

    return app


class FallbackAIHandler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, data: Dict[str, Any]):
        body = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: Any) -> None:
        return  # Keep stdout clean; Node backend handles structured logging

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"status": "ok", "engine": "python3-stdlib", "model_version": settings.MODEL_VERSION})
        elif self.path == "/evaluate-benchmark":
            self._send_json(200, run_full_evaluation())
        else:
            self._send_json(404, {"error": "Not found"})

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_json(400, {"error": "Invalid JSON body"})
            return

        routes = {
            "/parse-resume": handle_parse_resume,
            "/analyze-resume": handle_analyze_resume,
            "/match-jobs": handle_match_jobs,
            "/skill-gap": handle_skill_gap,
            "/evaluate-interview": handle_evaluate_interview,
        }
        handler = routes.get(self.path)
        if not handler:
            self._send_json(404, {"error": "Unknown AI endpoint"})
            return

        try:
            result = handler(payload)
            self._send_json(200, result)
        except ValueError as exc:
            self._send_json(400, {"error": str(exc)})
        except Exception as exc:
            self._send_json(500, {"error": f"AI service error: {exc}"})


if __name__ == "__main__":
    try:
        import uvicorn  # type: ignore
        fastapi_app = create_fastapi_app()
        uvicorn.run(fastapi_app, host=settings.HOST, port=settings.PORT, log_level="warning")
    except ImportError:
        server = ThreadingHTTPServer((settings.HOST, settings.PORT), FallbackAIHandler)
        print(f"CareerPilot Python AI service running on http://{settings.HOST}:{settings.PORT} (stdlib mode)")
        server.serve_forever()

import io
import re
import zipfile
import zlib
import xml.etree.ElementTree as ET
from typing import Any, Dict, List
from app.services.skill_taxonomy import extract_skills_from_text

SECTION_PATTERNS = {
    "education": r"(?:^|\n)\s*(?:education|academic background|qualifications)\b",
    "experience": r"(?:^|\n)\s*(?:work experience|experience|employment history|professional experience)\b",
    "internships": r"(?:^|\n)\s*(?:internships?|industrial training)\b",
    "projects": r"(?:^|\n)\s*(?:projects?|key projects|academic projects|personal projects)\b",
    "skills": r"(?:^|\n)\s*(?:skills|technical skills|core competencies|technologies)\b",
    "certifications": r"(?:^|\n)\s*(?:certifications?|licenses?|courses)\b",
    "achievements": r"(?:^|\n)\s*(?:achievements?|awards?|honors?|accomplishments)\b",
    "summary": r"(?:^|\n)\s*(?:summary|objective|profile|about me)\b",
}


def extract_text_from_docx_bytes(data: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            if "word/document.xml" not in zf.namelist():
                raise ValueError("Missing word/document.xml inside DOCX archive")
            xml_bytes = zf.read("word/document.xml")
            root = ET.fromstring(xml_bytes)
            paragraphs: List[str] = []
            for elem in root.iter():
                tag = elem.tag.split("}")[-1]
                if tag == "p":
                    texts = [t.text for t in elem.iter() if t.tag.split("}")[-1] == "t" and t.text]
                    line = "".join(texts).strip()
                    if line:
                        paragraphs.append(line)
            return "\n".join(paragraphs)
    except Exception as exc:
        raise ValueError(f"Failed to parse DOCX content: {exc}") from exc


def extract_text_from_pdf_bytes(data: bytes) -> str:
    # Try pypdf if available in full environment
    try:
        from pypdf import PdfReader  # type: ignore
        reader = PdfReader(io.BytesIO(data))
        pages = [page.extract_text() or "" for page in reader.pages]
        joined = "\n".join(pages).strip()
        if joined:
            return joined
    except ImportError:
        pass
    except Exception:
        pass

    # Pure-Python PDF text stream extractor for standard uncompressed & FlateDecode PDF streams
    raw_text_chunks: List[str] = []
    stream_matches = re.findall(rb"stream\r?\n(.*?)\r?\nendstream", data, flags=re.DOTALL)
    for stream in stream_matches:
        decoded = stream
        try:
            decoded = zlib.decompress(stream)
        except Exception:
            pass
        text_str = decoded.decode("latin-1", errors="ignore")
        # Extract literal strings inside PDF Tj / TJ operators
        literals = re.findall(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)", text_str)
        if literals:
            cleaned = [
                lit.replace("\\n", "\n").replace("\\r", " ").replace("\\(", "(").replace("\\)", ")").replace("\\\\", "\\")
                for lit in literals
            ]
            chunk = " ".join(cleaned).strip()
            if len(chunk) > 2:
                raw_text_chunks.append(chunk)

    extracted = "\n".join(raw_text_chunks).strip()
    if not extracted:
        # Fallback ASCII printable extraction from PDF if uncompressed plain text
        fallback = re.findall(rb"[A-Za-z0-9@.,:;+\-/#() \t\n]{12,}", data)
        filtered = [
            b.decode("latin-1", errors="ignore").strip()
            for b in fallback
            if not b.startswith((b"obj", b"endobj", b"PDF-", b"xref", b"trailer", b"Font", b"Catalog"))
        ]
        extracted = "\n".join(filtered[:120]).strip()
    return extracted


def _split_sections(text: str) -> Dict[str, str]:
    lines = text.splitlines()
    sections: Dict[str, List[str]] = {"header": []}
    current = "header"

    heading_map = {
        "education": ["education", "academic background", "qualifications"],
        "experience": ["work experience", "experience", "employment history", "professional experience"],
        "internships": ["internship", "internships", "industrial training"],
        "projects": ["projects", "key projects", "academic projects", "personal projects"],
        "skills": ["skills", "technical skills", "core competencies", "technologies"],
        "certifications": ["certifications", "certification", "licenses", "courses"],
        "achievements": ["achievements", "awards", "honors", "accomplishments"],
        "summary": ["summary", "objective", "profile", "about me"],
    }

    for line in lines:
        stripped = line.strip()
        normalized = re.sub(r"[:\-_|]+$", "", stripped).strip().lower()
        matched_section = None
        if len(normalized) <= 40:
            for sec, keywords in heading_map.items():
                if normalized in keywords:
                    matched_section = sec
                    break
        if matched_section:
            current = matched_section
            sections.setdefault(current, [])
        else:
            sections.setdefault(current, []).append(stripped)

    return {k: "\n".join([ln for ln in v if ln]).strip() for k, v in sections.items()}


def parse_resume_text(raw_text: str) -> Dict[str, Any]:
    cleaned = re.sub(r"\r\n?", "\n", raw_text).strip()
    lines = [ln.strip() for ln in cleaned.splitlines() if ln.strip()]

    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", cleaned)
    phone_match = re.search(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}", cleaned)
    linkedin_match = re.search(r"https?://(?:www\.)?linkedin\.com/in/[A-Za-z0-9_-]+", cleaned, re.I)
    github_match = re.search(r"https?://(?:www\.)?github\.com/[A-Za-z0-9_-]+", cleaned, re.I)

    name = None
    if lines:
        first = lines[0]
        if "@" not in first and len(first.split()) <= 5 and not re.search(r"\d{4}", first):
            name = first

    sections = _split_sections(cleaned)
    extracted_skills = extract_skills_from_text(cleaned)

    def to_items(sec_name: str) -> List[str]:
        block = sections.get(sec_name, "")
        if not block:
            return []
        return [ln.lstrip("•-* ").strip() for ln in block.splitlines() if ln.strip()]

    return {
        "name": name,
        "contact": {
            "email": email_match.group(0) if email_match else None,
            "phone": phone_match.group(0).strip() if phone_match else None,
            "linkedin": linkedin_match.group(0) if linkedin_match else None,
            "github": github_match.group(0) if github_match else None,
        },
        "summary": sections.get("summary") or None,
        "education": to_items("education"),
        "technical_skills": extracted_skills["technical_skills"],
        "soft_skills": extracted_skills["soft_skills"],
        "projects": to_items("projects"),
        "work_experience": to_items("experience"),
        "internships": to_items("internships"),
        "certifications": to_items("certifications"),
        "achievements": to_items("achievements"),
        "word_count": len(re.findall(r"\b\w+\b", cleaned)),
        "raw_text": cleaned,
    }


def analyze_resume(parsed: Dict[str, Any], target_keywords: List[str] | None = None) -> Dict[str, Any]:
    """
    Rule-based transparent resume quality evaluator.
    Rubric weights (100 points total):
      - Section completeness: 30 pts
      - Skill coverage: 25 pts
      - Project & experience presentation: 25 pts
      - Readability & quantifiable impact: 20 pts
    """
    raw_text = parsed.get("raw_text", "")
    tech_skills = parsed.get("technical_skills", [])
    soft_skills = parsed.get("soft_skills", [])
    education = parsed.get("education", [])
    projects = parsed.get("projects", [])
    work_exp = parsed.get("work_experience", [])
    internships = parsed.get("internships", [])
    certifications = parsed.get("certifications", [])
    achievements = parsed.get("achievements", [])
    contact = parsed.get("contact", {})
    word_count = parsed.get("word_count", 0)

    missing_sections: List[str] = []
    if not contact.get("email"):
        missing_sections.append("Contact Email")
    if not education:
        missing_sections.append("Education")
    if not tech_skills:
        missing_sections.append("Technical Skills")
    if not projects:
        missing_sections.append("Projects")
    if not work_exp and not internships:
        missing_sections.append("Work Experience / Internships")
    if not certifications:
        missing_sections.append("Certifications")
    if not achievements:
        missing_sections.append("Achievements")

    # 1. Section completeness (30 pts)
    section_score = 0.0
    if contact.get("email"):
        section_score += 5
    if education:
        section_score += 6
    if tech_skills:
        section_score += 6
    if projects:
        section_score += 6
    if work_exp or internships:
        section_score += 5
    if certifications or achievements:
        section_score += 2

    # 2. Skill coverage (25 pts)
    tech_pts = min(20.0, len(tech_skills) * 2.0)
    soft_pts = min(5.0, len(soft_skills) * 1.5)
    skill_score = tech_pts + soft_pts

    # 3. Project & experience presentation (25 pts)
    action_verbs = [
        "built", "developed", "engineered", "designed", "implemented", "deployed",
        "optimized", "reduced", "improved", "automated", "architected", "led", "created",
    ]
    lower_text = raw_text.lower()
    verb_hits = sum(1 for v in action_verbs if re.search(rf"\b{v}\b", lower_text))
    quant_hits = len(re.findall(r"\b\d+(?:\.\d+)?%|\b\d+x\b|\$\d+|\b\d+\+\b", raw_text))
    exp_items = len(projects) + len(work_exp) + len(internships)
    presentation_score = min(12.0, exp_items * 2.5) + min(8.0, verb_hits * 1.3) + min(5.0, quant_hits * 1.5)

    # 4. Readability & length (20 pts)
    if 250 <= word_count <= 900:
        length_pts = 12.0
    elif 150 <= word_count < 250 or 900 < word_count <= 1300:
        length_pts = 8.0
    elif word_count > 50:
        length_pts = 4.0
    else:
        length_pts = 1.0

    sentences = [s.strip() for s in re.split(r"[.!?\n]+", raw_text) if len(s.strip().split()) >= 3]
    avg_words = (sum(len(s.split()) for s in sentences) / len(sentences)) if sentences else 0
    readability_pts = 8.0 if 8 <= avg_words <= 22 else (5.0 if avg_words > 0 else 2.0)
    readability_score = length_pts + readability_pts

    total_score = round(min(100.0, section_score + skill_score + presentation_score + readability_score), 1)

    suggestions: List[str] = []
    if not contact.get("linkedin") and not contact.get("github"):
        suggestions.append("Add clickable GitHub or LinkedIn profile links in the header for recruiter verification.")
    if len(tech_skills) < 6:
        suggestions.append("List concrete programming languages, frameworks, databases, and tools in a dedicated Skills section.")
    if quant_hits < 2:
        suggestions.append("Add measurable impact metrics to project and experience bullets (e.g., latency reduction %, users served, test coverage).")
    if verb_hits < 3:
        suggestions.append("Start experience and project bullets with strong engineering action verbs (Engineered, Implemented, Optimized, Deployed).")
    if word_count < 200:
        suggestions.append("Expand project descriptions with architecture details, APIs built, and problem statements (target 300–750 words).")
    if not missing_sections and total_score >= 80:
        suggestions.append("Tailor summary and top project bullets toward the exact technical stack of your target roles.")

    keyword_coverage = None
    if target_keywords:
        normalized_targets = [kw.strip() for kw in target_keywords if kw.strip()]
        matched_kw = [kw for kw in normalized_targets if kw.lower() in lower_text]
        missing_kw = [kw for kw in normalized_targets if kw.lower() not in lower_text]
        pct = round((len(matched_kw) / len(normalized_targets)) * 100, 1) if normalized_targets else 0.0
        keyword_coverage = {
            "coverage_percent": pct,
            "matched_keywords": matched_kw,
            "missing_keywords": missing_kw,
        }

    return {
        "overall_score": total_score,
        "breakdown": {
            "section_completeness": {"score": round(section_score, 1), "max": 30},
            "skill_coverage": {"score": round(skill_score, 1), "max": 25},
            "presentation_and_impact": {"score": round(presentation_score, 1), "max": 25},
            "readability_and_structure": {"score": round(readability_score, 1), "max": 20},
        },
        "detected_skills": tech_skills + soft_skills,
        "missing_sections": missing_sections,
        "suggested_improvements": suggestions,
        "keyword_coverage": keyword_coverage,
        "methodology_note": (
            "Score is computed via deterministic rubric rules (Section Completeness 30%, "
            "Skill Coverage 25%, Presentation & Measurable Impact 25%, Readability 20%). "
            "It reflects structural clarity and completeness rather than proprietary commercial ATS scoring."
        ),
    }

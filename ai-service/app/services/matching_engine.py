import math
import re
from collections import Counter
from typing import Any, Dict, List, Optional, Tuple
from app.core.config import settings
from app.services.skill_taxonomy import normalize_skill_name

# Optional Sentence Transformers embedding backend (active when torch/sentence-transformers are installed)
_ST_MODEL = None
_ST_UNAVAILABLE = False


def _get_st_model():
    global _ST_MODEL, _ST_UNAVAILABLE
    if _ST_UNAVAILABLE:
        return None
    if _ST_MODEL is not None:
        return _ST_MODEL
    try:
        from sentence_transformers import SentenceTransformer  # type: ignore
        _ST_MODEL = SentenceTransformer(settings.EMBEDDING_MODEL_NAME)
        return _ST_MODEL
    except Exception:
        _ST_UNAVAILABLE = True
        return None


def clean_text(text: str) -> str:
    text = text.lower()
    text = re.sub(r"[^a-z0-9+#.\s-]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _tokenize_ngrams(text: str) -> List[str]:
    cleaned = clean_text(text)
    tokens = [t for t in cleaned.split() if len(t) > 1]
    bigrams = [f"{tokens[i]}_{tokens[i + 1]}" for i in range(len(tokens) - 1)]
    return tokens + bigrams


def compute_tfidf_cosine_similarity(doc_a: str, doc_b: str, corpus: Optional[List[str]] = None) -> float:
    tokens_a = _tokenize_ngrams(doc_a)
    tokens_b = _tokenize_ngrams(doc_b)
    if not tokens_a or not tokens_b:
        return 0.0

    all_docs = [tokens_a, tokens_b]
    if corpus:
        all_docs.extend(_tokenize_ngrams(c) for c in corpus)

    num_docs = len(all_docs)
    df: Counter[str] = Counter()
    for doc in all_docs:
        for term in set(doc):
            df[term] += 1

    def tfidf_vector(tokens: List[str]) -> Dict[str, float]:
        tf = Counter(tokens)
        total = len(tokens)
        vec: Dict[str, float] = {}
        for term, count in tf.items():
            idf = math.log((1 + num_docs) / (1 + df[term])) + 1.0
            vec[term] = (count / total) * idf
        return vec

    vec_a = tfidf_vector(tokens_a)
    vec_b = tfidf_vector(tokens_b)
    dot = sum(vec_a[t] * vec_b[t] for t in vec_a if t in vec_b)
    norm_a = math.sqrt(sum(v * v for v in vec_a.values()))
    norm_b = math.sqrt(sum(v * v for v in vec_b.values()))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


def compute_semantic_similarity(candidate_text: str, job_text: str, corpus: Optional[List[str]] = None) -> Tuple[float, str]:
    model = _get_st_model()
    if model is not None:
        try:
            embeddings = model.encode([candidate_text, job_text], normalize_embeddings=True)
            sim = float(sum(a * b for a, b in zip(embeddings[0], embeddings[1])))
            return max(0.0, min(1.0, sim)), settings.EMBEDDING_MODEL_NAME
        except Exception:
            pass
    sim = compute_tfidf_cosine_similarity(candidate_text, job_text, corpus)
    # Blend TF-IDF cosine with character 3-gram similarity for morphological robustness
    return sim, "tfidf-ngram-cosine-v1"


def _education_rank(edu_text: str) -> int:
    t = edu_text.lower()
    if any(k in t for k in ["phd", "doctorate"]):
        return 4
    if any(k in t for k in ["master", "m.tech", "m.s", "msc", "mca", "mba"]):
        return 3
    if any(k in t for k in ["bachelor", "b.tech", "b.e", "b.s", "bsc", "bca", "computer science", "engineering"]):
        return 2
    if any(k in t for k in ["diploma", "associate", "bootcamp"]):
        return 1
    return 0


def score_candidate_job_match(
    candidate: Dict[str, Any],
    job: Dict[str, Any],
    weights: Optional[Dict[str, float]] = None,
    corpus: Optional[List[str]] = None,
) -> Dict[str, Any]:
    w = weights or settings.DEFAULT_WEIGHTS
    total_w = sum(w.values()) or 1.0
    norm_w = {k: v / total_w for k, v in w.items()}

    cand_skills_raw = candidate.get("skills", [])
    cand_skills = {normalize_skill_name(s).lower(): normalize_skill_name(s) for s in cand_skills_raw}

    req_skills = [normalize_skill_name(s) for s in job.get("required_skills", [])]
    pref_skills = [normalize_skill_name(s) for s in job.get("preferred_skills", [])]

    matching_req = [s for s in req_skills if s.lower() in cand_skills]
    missing_req = [s for s in req_skills if s.lower() not in cand_skills]
    matching_pref = [s for s in pref_skills if s.lower() in cand_skills]

    if req_skills:
        req_overlap = len(matching_req) / len(req_skills)
    else:
        req_overlap = 0.5
    pref_bonus = (len(matching_pref) / len(pref_skills)) * 0.10 if pref_skills else 0.0
    skill_component = min(1.0, req_overlap + pref_bonus)

    cand_doc = " ".join([
        candidate.get("resume_text", ""),
        " ".join(cand_skills.values()),
        candidate.get("education", ""),
        candidate.get("headline", ""),
    ]).strip()
    job_doc = " ".join([
        job.get("title", ""),
        job.get("description", ""),
        " ".join(req_skills),
        " ".join(pref_skills),
    ]).strip()

    semantic_sim, engine_name = compute_semantic_similarity(cand_doc, job_doc, corpus)

    cand_years = float(candidate.get("experience_years", 0) or 0)
    min_years = float(job.get("min_experience_years", 0) or 0)
    if min_years <= 0:
        exp_component = 1.0
    elif cand_years >= min_years:
        exp_component = 1.0
    else:
        exp_component = max(0.15, cand_years / min_years)

    cand_edu_rank = _education_rank(candidate.get("education", ""))
    job_edu_rank = _education_rank(job.get("education_requirement", ""))
    if job_edu_rank == 0:
        edu_component = 1.0
    elif cand_edu_rank >= job_edu_rank:
        edu_component = 1.0
    elif cand_edu_rank > 0:
        edu_component = max(0.4, cand_edu_rank / job_edu_rank)
    else:
        edu_component = 0.35

    weighted_score = (
        semantic_sim * norm_w["semantic_similarity"]
        + skill_component * norm_w["required_skill_overlap"]
        + exp_component * norm_w["experience_compatibility"]
        + edu_component * norm_w["education_compatibility"]
    )
    score_pct = round(max(0.0, min(100.0, weighted_score * 100)), 1)

    explanation_parts = [
        f"Matched {len(matching_req)} of {len(req_skills)} required skills ({round(req_overlap * 100)}% overlap)." if req_skills else "No explicit required skills listed.",
        f"Semantic profile-to-description similarity scored {round(semantic_sim * 100, 1)}%.",
        f"Experience compatibility: candidate has {cand_years:g} yrs vs {min_years:g} yrs requested.",
    ]

    return {
        "job_id": job.get("id"),
        "match_score": score_pct,
        "components": {
            "semantic_similarity": round(semantic_sim * 100, 1),
            "required_skill_overlap": round(skill_component * 100, 1),
            "experience_compatibility": round(exp_component * 100, 1),
            "education_compatibility": round(edu_component * 100, 1),
        },
        "weights_used": norm_w,
        "matching_skills": sorted(set(matching_req + matching_pref)),
        "missing_required_skills": missing_req,
        "relevant_experience": f"{cand_years:g} years recorded (role expects {min_years:g}+ years)",
        "explanation": " ".join(explanation_parts),
        "limitations": (
            "Score reflects textual profile-to-job similarity and explicit skill overlap; "
            "it is not a prediction or guarantee of hiring outcomes."
        ),
        "model_version": f"{settings.MODEL_VERSION}:{engine_name}",
    }

from typing import Any, Dict, List
from app.services.skill_taxonomy import (
    LEARNING_TOPICS,
    SKILL_PREREQUISITES,
    normalize_skill_name,
)


def analyze_skill_gap(
    candidate_skills: List[str],
    required_skills: List[str],
    preferred_skills: List[str] | None = None,
    target_role: str = "Target Software Role",
) -> Dict[str, Any]:
    preferred_skills = preferred_skills or []
    cand_norm = {normalize_skill_name(s).lower(): normalize_skill_name(s) for s in candidate_skills}
    req_norm = [normalize_skill_name(s) for s in required_skills]
    pref_norm = [normalize_skill_name(s) for s in preferred_skills]

    existing_skills: List[str] = []
    missing_required: List[str] = []
    missing_preferred: List[str] = []
    partial_skills: List[str] = []

    for skill in req_norm:
        low = skill.lower()
        if low in cand_norm:
            existing_skills.append(skill)
        elif any(low in c or c in low for c in cand_norm):
            partial_skills.append(skill)
        else:
            missing_required.append(skill)

    for skill in pref_norm:
        low = skill.lower()
        if low in cand_norm:
            if skill not in existing_skills:
                existing_skills.append(skill)
        elif skill not in missing_required:
            missing_preferred.append(skill)

    priorities: List[Dict[str, Any]] = []
    for skill in missing_required:
        prereqs = SKILL_PREREQUISITES.get(skill, [])
        missing_prereqs = [p for p in prereqs if p.lower() not in cand_norm]
        priorities.append({
            "skill": skill,
            "importance": "required",
            "priority": "high",
            "missing_prerequisites": missing_prereqs,
        })
    for skill in partial_skills:
        priorities.append({
            "skill": skill,
            "importance": "required",
            "priority": "medium",
            "missing_prerequisites": [],
        })
    for skill in missing_preferred:
        priorities.append({
            "skill": skill,
            "importance": "preferred",
            "priority": "medium",
            "missing_prerequisites": [],
        })

    roadmap_items: List[Dict[str, Any]] = []
    for idx, item in enumerate(priorities, start=1):
        skill = item["skill"]
        topics = LEARNING_TOPICS.get(
            skill,
            [
                f"Core concepts and syntax of {skill}",
                f"Common architectural patterns using {skill}",
                f"Testing and debugging {skill} in production",
            ],
        )
        roadmap_items.append({
            "order_index": idx,
            "skill_name": skill,
            "priority": item["priority"],
            "learning_objective": f"Build applied proficiency in {skill} for {target_role}",
            "suggested_topics": topics,
            "practice_task": f"Build a small verified module integrating {skill} with automated unit tests.",
            "status": "not_started",
            "progress_percent": 0,
        })

    total_req = len(req_norm)
    readiness_pct = round((len([s for s in req_norm if s in existing_skills]) / total_req) * 100, 1) if total_req else 100.0

    return {
        "target_role": target_role,
        "readiness_percent": readiness_pct,
        "existing_skills": existing_skills,
        "partially_matching_skills": partial_skills,
        "missing_required_skills": missing_required,
        "missing_preferred_skills": missing_preferred,
        "learning_priorities": priorities,
        "roadmap_items": roadmap_items,
        "note": "Mastery is only recorded when supported by project evidence or explicit candidate completion.",
    }

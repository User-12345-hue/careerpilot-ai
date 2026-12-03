# AI Matching & Evaluation Methodology

## 1. Weighted Job Matching Formula
Default configurable weights (normalized to sum to 1.0):
- **Semantic Similarity (40%)**: Cosine similarity between normalized candidate profile/resume text and job description/skills (`sentence-transformers/all-MiniLM-L6-v2` when available, TF-IDF unigram+bigram cosine fallback).
- **Required Skill Overlap (35%)**: Ratio of matched required skills plus up to 10% preferred skill bonus.
- **Experience Compatibility (15%)**: Ratio of candidate experience years to minimum required years (capped at 1.0).
- **Education Compatibility (10%)**: Ordinal qualification compatibility rank.

## 2. Resume Analysis Rubric (100 Points)
- Section Completeness: 30 pts
- Skill Coverage: 25 pts
- Project & Experience Presentation (action verbs & quantified metrics): 25 pts
- Readability & Word Count Structure: 20 pts

## 3. Evaluation Benchmark (`ai-service/app/evaluation/evaluate.py`)
Evaluates synthetic labelled resumes and a 4-job relevance ranking ground truth on:
- Resume field extraction accuracy
- Skill extraction Precision, Recall, and F1-score
- Job matching Precision@2, Recall@2, and NDCG@4
- Interview evaluator monotonic separation between strong and weak responses

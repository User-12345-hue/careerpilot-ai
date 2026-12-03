import re
from typing import Dict, List, Set

# Curated technical and soft skill ontology with canonical names and aliases
TECHNICAL_SKILLS: Dict[str, List[str]] = {
    "Python": ["python", "python3", "py"],
    "TypeScript": ["typescript", "ts"],
    "JavaScript": ["javascript", "js", "ecmascript", "es6"],
    "React": ["react", "reactjs", "react.js", "react 19"],
    "Next.js": ["next.js", "nextjs"],
    "Node.js": ["node.js", "nodejs", "node"],
    "Express.js": ["express", "express.js", "expressjs"],
    "FastAPI": ["fastapi"],
    "Django": ["django"],
    "Flask": ["flask"],
    "Java": ["java", "jvm"],
    "Spring Boot": ["spring boot", "springboot"],
    "C++": ["c++", "cpp"],
    "C": ["c programming", "ansi c"],
    "Go": ["golang", "go language"],
    "Rust": ["rust", "rustlang"],
    "SQL": ["sql", "structured query language"],
    "PostgreSQL": ["postgresql", "postgres", "psql"],
    "MySQL": ["mysql"],
    "SQLite": ["sqlite", "sqlite3"],
    "MongoDB": ["mongodb", "mongo"],
    "Redis": ["redis"],
    "Prisma": ["prisma", "prisma orm"],
    "Docker": ["docker", "dockerfile", "docker-compose", "docker compose"],
    "Kubernetes": ["kubernetes", "k8s"],
    "AWS": ["aws", "amazon web services", "ec2", "s3", "lambda"],
    "GCP": ["gcp", "google cloud", "cloud run", "cloud sql"],
    "Azure": ["azure", "microsoft azure"],
    "CI/CD": ["ci/cd", "github actions", "gitlab ci", "jenkins"],
    "Git": ["git", "github", "gitlab"],
    "Linux": ["linux", "ubuntu", "bash", "shell scripting"],
    "REST APIs": ["rest", "rest api", "restful", "openapi", "swagger"],
    "GraphQL": ["graphql"],
    "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"],
    "HTML/CSS": ["html", "html5", "css", "css3"],
    "Machine Learning": ["machine learning", "ml", "supervised learning", "unsupervised learning"],
    "Deep Learning": ["deep learning", "neural networks", "cnn", "rnn", "transformers"],
    "PyTorch": ["pytorch", "torch"],
    "TensorFlow": ["tensorflow", "keras"],
    "Scikit-learn": ["scikit-learn", "sklearn"],
    "Pandas": ["pandas"],
    "NumPy": ["numpy"],
    "NLP": ["nlp", "natural language processing", "spacy", "nltk", "huggingface"],
    "LLMs": ["llm", "llms", "large language models", "rag", "prompt engineering", "langchain"],
    "Sentence Transformers": ["sentence transformers", "sentence-transformers", "sentence embeddings"],
    "Data Analysis": ["data analysis", "eda", "exploratory data analysis"],
    "Power BI": ["power bi", "powerbi"],
    "Tableau": ["tableau"],
    "Pytest": ["pytest", "unittest"],
    "Vitest": ["vitest", "jest", "testing library"],
    "Playwright": ["playwright", "cypress", "selenium"],
    "Cybersecurity": ["cybersecurity", "owasp", "oauth", "jwt", "rbac"],
    "System Design": ["system design", "microservices", "distributed systems"],
}

SOFT_SKILLS: Dict[str, List[str]] = {
    "Communication": ["communication", "technical writing", "documentation", "presentation"],
    "Problem Solving": ["problem solving", "problem-solving", "analytical thinking", "debugging"],
    "Teamwork": ["teamwork", "collaboration", "cross-functional", "agile", "scrum"],
    "Leadership": ["leadership", "mentoring", "ownership", "team lead"],
    "Time Management": ["time management", "prioritization", "deadline"],
    "Adaptability": ["adaptability", "fast learner", "self-motivated"],
}

SKILL_PREREQUISITES: Dict[str, List[str]] = {
    "React": ["JavaScript", "HTML/CSS"],
    "Next.js": ["React", "TypeScript"],
    "TypeScript": ["JavaScript"],
    "FastAPI": ["Python", "REST APIs"],
    "PyTorch": ["Python", "NumPy"],
    "Machine Learning": ["Python", "Pandas", "NumPy"],
    "Deep Learning": ["Machine Learning", "PyTorch"],
    "NLP": ["Python", "Machine Learning"],
    "Sentence Transformers": ["NLP", "PyTorch"],
    "Kubernetes": ["Docker", "Linux"],
    "Prisma": ["SQL", "TypeScript"],
}

LEARNING_TOPICS: Dict[str, List[str]] = {
    "Python": ["Data structures & comprehensions", "Asyncio & typing", "Virtual environments & packaging"],
    "TypeScript": ["Strict type narrowing & generics", "Zod schema inference", "Async error boundaries"],
    "React": ["Hooks & state architecture", "TanStack Query data synchronization", "Accessible component patterns"],
    "Node.js": ["Express middleware & routing", "Streams, buffers & file handling", "Process & security hardening"],
    "PostgreSQL": ["Normalized schema & indexes", "Joins, CTEs & query plans", "Transactions & isolation levels"],
    "Docker": ["Multi-stage Dockerfiles", "Docker Compose networking & volumes", "Container health checks"],
    "FastAPI": ["Pydantic request/response models", "Dependency injection", "Async endpoints & OpenAPI"],
    "Machine Learning": ["Feature engineering & pipelines", "Cross-validation & metrics", "Bias-variance trade-offs"],
    "PyTorch": ["Tensors & autograd", "Dataset & DataLoader patterns", "Training loops & evaluation"],
    "NLP": ["Tokenization & embeddings", "Cosine similarity & retrieval", "Precision/Recall/F1 evaluation"],
    "Redis": ["Caching strategies (TTL & invalidation)", "Rate limiting with counters", "Pub/Sub fundamentals"],
    "Kubernetes": ["Pods, Deployments & Services", "ConfigMaps & Secrets", "Liveness & readiness probes"],
    "CI/CD": ["Automated lint & type-check workflows", "Test matrix execution", "Container image builds"],
    "System Design": ["API gateway & caching layers", "Database sharding & replication", "Queue-based async workers"],
}

def normalize_skill_name(raw: str) -> str:
    cleaned = raw.strip().lower()
    for canonical, aliases in {**TECHNICAL_SKILLS, **SOFT_SKILLS}.items():
        if cleaned == canonical.lower() or cleaned in aliases:
            return canonical
    return raw.strip()

def extract_skills_from_text(text: str) -> Dict[str, List[str]]:
    lowered = f" {text.lower()} "
    found_tech: Set[str] = set()
    found_soft: Set[str] = set()

    for canonical, aliases in TECHNICAL_SKILLS.items():
        for alias in aliases:
            escaped = re.escape(alias)
            # Match whole token boundaries, handling C++ / C# / Node.js cleanly
            pattern = rf"(?<![a-z0-9]){escaped}(?![a-z0-9])"
            if re.search(pattern, lowered):
                found_tech.add(canonical)
                break

    for canonical, aliases in SOFT_SKILLS.items():
        for alias in aliases:
            escaped = re.escape(alias)
            pattern = rf"(?<![a-z0-9]){escaped}(?![a-z0-9])"
            if re.search(pattern, lowered):
                found_soft.add(canonical)
                break

    return {
        "technical_skills": sorted(found_tech),
        "soft_skills": sorted(found_soft),
    }

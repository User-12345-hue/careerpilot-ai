import os

class Settings:
    HOST: str = os.getenv("AI_SERVICE_HOST", "127.0.0.1")
    PORT: int = int(os.getenv("AI_SERVICE_PORT", "8001"))
    EMBEDDING_MODEL_NAME: str = os.getenv(
        "EMBEDDING_MODEL_NAME", "sentence-transformers/all-MiniLM-L6-v2"
    )
    MODEL_VERSION: str = "careerpilot-ml-v1.2.0"
    DEFAULT_WEIGHTS = {
        "semantic_similarity": 0.40,
        "required_skill_overlap": 0.35,
        "experience_compatibility": 0.15,
        "education_compatibility": 0.10,
    }

settings = Settings()

export type UserRole = 'candidate' | 'recruiter' | 'admin';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  emailVerified?: boolean;
  status?: string;
}

export interface JobListing {
  id: string;
  title: string;
  description: string;
  company_name: string;
  company_industry?: string;
  company_description?: string;
  company_website?: string;
  location: string;
  work_mode: 'remote' | 'hybrid' | 'onsite';
  employment_type: 'full_time' | 'part_time' | 'internship' | 'contract';
  category: string;
  experience_min_years: number;
  education_requirement?: string;
  salary_min?: number | null;
  salary_max?: number | null;
  currency?: string;
  deadline?: string | null;
  status: string;
  isDemo: boolean;
  source_name: string;
  source_url?: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
  isSaved?: boolean;
  hasApplied?: boolean;
  created_at: string;
}

export interface MatchRecommendation {
  jobId: string;
  title: string;
  companyName: string;
  location: string;
  workMode: string;
  employmentType: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  isDemo: boolean;
  sourceName: string;
  matchScore: number;
  components: {
    semantic_similarity: number;
    required_skill_overlap: number;
    experience_compatibility: number;
    education_compatibility: number;
  };
  matchingSkills: string[];
  missingRequiredSkills: string[];
  explanation: string;
  modelVersion: string;
  updatedAt: string;
}

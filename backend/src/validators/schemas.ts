import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must contain an uppercase letter')
    .regex(/[0-9]/, 'Password must contain a number'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  role: z.enum(['candidate', 'recruiter']).default('candidate'),
  companyName: z.string().trim().max(120).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const adminBootstrapSchema = z.object({
  email: z.string().trim().email(),
  fullName: z.string().trim().min(2).max(100),
  password: z
    .string()
    .min(10, 'Admin password must be at least 10 characters')
    .max(128)
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16),
  newPassword: z
    .string()
    .min(8)
    .max(128)
    .regex(/[A-Z]/)
    .regex(/[0-9]/),
});

export const candidateProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  headline: z.string().trim().max(180).optional(),
  bio: z.string().trim().max(2000).optional(),
  location: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  education: z.string().trim().max(300).optional(),
  experienceYears: z.number().min(0).max(50).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(60).optional(),
  targetRole: z.string().trim().max(120).optional(),
  githubUrl: z.string().trim().url().or(z.literal('')).optional(),
  linkedinUrl: z.string().trim().url().or(z.literal('')).optional(),
  portfolioUrl: z.string().trim().url().or(z.literal('')).optional(),
});

export const jobCreateSchema = z.object({
  title: z.string().trim().min(3).max(150),
  description: z.string().trim().min(30).max(8000),
  experienceMinYears: z.number().min(0).max(30).default(0),
  educationRequirement: z.string().trim().max(200).optional(),
  salaryMin: z.number().int().min(0).optional(),
  salaryMax: z.number().int().min(0).optional(),
  currency: z.string().trim().min(3).max(5).default('USD'),
  location: z.string().trim().min(2).max(120),
  workMode: z.enum(['remote', 'hybrid', 'onsite']),
  employmentType: z.enum(['full_time', 'part_time', 'internship', 'contract']),
  category: z.string().trim().min(2).max(80).default('Software Engineering'),
  deadline: z.string().optional(),
  status: z.enum(['draft', 'published', 'paused', 'closed']).default('published'),
  requiredSkills: z.array(z.string().trim().min(1)).min(1, 'At least one required skill is needed'),
  preferredSkills: z.array(z.string().trim().min(1)).default([]),
});

export const applicationCreateSchema = z.object({
  jobId: z.string().min(1),
  resumeId: z.string().optional(),
  notes: z.string().max(1500).optional(),
  status: z.enum(['saved', 'applied']).default('applied'),
});

export const applicationUpdateSchema = z.object({
  status: z.enum(['saved', 'applied', 'assessment', 'interview', 'offered', 'rejected', 'withdrawn']).optional(),
  notes: z.string().max(1500).optional(),
});

export const matchingAnalyzeSchema = z.object({
  jobId: z.string().optional(),
  weights: z
    .object({
      semantic_similarity: z.number().min(0).max(1),
      required_skill_overlap: z.number().min(0).max(1),
      experience_compatibility: z.number().min(0).max(1),
      education_compatibility: z.number().min(0).max(1),
    })
    .optional(),
});

export const interviewCreateSchema = z.object({
  roleTitle: z.string().trim().min(2).max(120),
  experienceLevel: z.enum(['Entry-Level / Graduate', 'Mid-Level (2-4 yrs)', 'Senior (5+ yrs)']),
  category: z.enum(['Mixed', 'Technical', 'HR & Behavioral', 'System Design']),
  questionCount: z.number().int().min(2).max(6).default(4),
});

export const interviewAnswerSchema = z.object({
  questionId: z.string().min(1),
  answerText: z.string().trim().min(3).max(5000),
});

export const assistantChatSchema = z.object({
  sessionId: z.string().optional(),
  message: z.string().trim().min(1).max(2000),
});

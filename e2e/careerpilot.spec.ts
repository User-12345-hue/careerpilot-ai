/**
 * Playwright End-to-End Test Specification for CareerPilot AI
 * Run against a running stack: npx playwright test e2e/careerpilot.spec.ts
 */
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';

test.describe('CareerPilot AI End-to-End User Journeys', () => {
  test('Candidate registers, uploads resume, runs AI matching, and applies to a job', async ({ page }) => {
    const uniqueEmail = `e2e.cand.${Date.now()}@example.com`;
    await page.goto(`${BASE_URL}/register`);
    await page.fill('#reg-name', 'E2E Candidate');
    await page.fill('#reg-email', uniqueEmail);
    await page.fill('#reg-password', 'Password123');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/candidate\/dashboard/);

    await page.goto(`${BASE_URL}/candidate/resumes`);
    await page.fill(
      'textarea',
      'E2E Candidate\ne2e@example.com\nEducation\nB.Tech CSE\nSkills\nPython, TypeScript, React, Node.js, PostgreSQL, Docker\nProjects\nBuilt semantic job matcher improving relevance by 25%.',
    );
    await page.click('button:has-text("Upload & Analyze Resume")');
    await expect(page.locator('text=Resume Quality Analysis')).toBeVisible();

    await page.goto(`${BASE_URL}/candidate/matching`);
    await page.click('button:has-text("Run AI Matching")');
    await expect(page.locator('text=Semantic')).toBeVisible();

    await page.goto(`${BASE_URL}/candidate/jobs`);
    await page.click('a:has-text("View Role") >> nth=0');
    await page.click('button:has-text("Submit Application")');
    await expect(page.locator('text=Status: applied')).toBeVisible();
  });
});

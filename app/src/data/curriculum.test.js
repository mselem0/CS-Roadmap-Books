import { describe, expect, it } from 'vitest';
import { CURRICULUM } from './curriculum.js';

describe('curriculum manifest v2', () => {
  const stageIds = new Set(CURRICULUM.stages.map((stage) => stage.id));
  const lessonIds = new Set(CURRICULUM.stages.flatMap((stage) => stage.lessons.map((item) => item.id)));
  const allIds = new Set([...stageIds, ...lessonIds]);

  it('has a stable top-level schedule and substantive stages', () => {
    expect(CURRICULUM.version).toBe(2);
    expect(CURRICULUM.weeklyHours).toBe(15);
    expect(CURRICULUM.goal.trim().length).toBeGreaterThan(40);
    expect(CURRICULUM.stages.length).toBeGreaterThanOrEqual(8);
    for (const stage of CURRICULUM.stages) {
      expect(stage.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(stage.title.trim()).not.toBe('');
      expect(stage.goal.trim().length).toBeGreaterThan(20);
      expect(stage.gate.length).toBeGreaterThanOrEqual(2);
      expect(stage.sources.length).toBeGreaterThan(0);
      expect(stage.lessons.length).toBeGreaterThanOrEqual(stage.id === 'cpp' ? 3 : 5);
    }
    expect(stageIds.size).toBe(CURRICULUM.stages.length);
  });

  it('uses unique lesson ids and valid prerequisite references', () => {
    const lessons = CURRICULUM.stages.flatMap((stage) => stage.lessons);
    expect(lessonIds.size).toBe(lessons.length);
    for (const item of lessons) {
      expect(item.id).toMatch(/^[a-z][a-z0-9.-]*$/);
      for (const prerequisite of item.prerequisites) {
        expect(allIds.has(prerequisite), `${item.id} prerequisite ${prerequisite}`).toBe(true);
      }
    }
  });

  it('gives each lesson actionable practice, recall, evidence, time and valid resources', () => {
    for (const stage of CURRICULUM.stages) {
      for (const item of stage.lessons) {
        for (const field of ['goal', 'learn', 'apply', 'recall', 'evidence']) {
          expect(item[field].trim().length, `${item.id}.${field}`).toBeGreaterThan(15);
        }
        expect(item.minutes).toBeGreaterThan(0);
        expect(item.resources.length).toBeGreaterThan(0);
        for (const resource of item.resources) {
          expect(resource.title.trim()).not.toBe('');
          expect(resource.why.trim().length).toBeGreaterThan(10);
          expect(resource.minutes).toBeGreaterThan(0);
          expect(['link', 'youtube', 'course']).toContain(resource.kind);
          expect(() => new URL(resource.url)).not.toThrow();
          expect(new URL(resource.url).protocol).toBe('https:');
        }
        for (const problem of item.problems) {
          expect(problem).toHaveLength(4);
          expect(problem[0]).toBe('lc');
          expect(problem.slice(1).every((part) => typeof part === 'string' && part.trim())).toBe(true);
        }
      }
      for (const source of stage.sources) {
        expect(source.title.trim()).not.toBe('');
        expect(source.scope.trim().length).toBeGreaterThan(15);
        expect(source.why.trim().length).toBeGreaterThan(15);
        expect(source.skip.trim().length).toBeGreaterThan(15);
        expect(() => new URL(source.url)).not.toThrow();
        expect(new URL(source.url).protocol).toBe('https:');
      }
    }
  });
});

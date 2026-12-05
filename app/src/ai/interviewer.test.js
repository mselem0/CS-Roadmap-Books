import { describe, it, expect } from 'vitest';
import { END_PHRASE, interviewContext, isInterviewDone, transcriptToText } from './interviewer.js';

describe('interviewer helpers', () => {
  it('builds context from a company', () => {
    const ctx = interviewContext({ id: 'amz', name: 'Amazon', levelName: 'SDE I', values: [{ id: 'own', en: 'Ownership', what: 'x', extra: 1 }] }, { question: 'Q?', kind: 'design' });
    expect(ctx).toEqual({ company: { id: 'amz', name: 'Amazon', levelName: 'SDE I' }, values: [{ id: 'own', en: 'Ownership', what: 'x' }], question: 'Q?', level: 'L4', kind: 'design' });
    expect(interviewContext(null).values).toEqual([]);
  });
  it('detects the end phrase', () => {
    expect(isInterviewDone(`Thanks. ${END_PHRASE}`)).toBe(true);
    expect(isInterviewDone('That’s all my questions')).toBe(true);
    expect(isInterviewDone('Tell me more.')).toBe(false);
  });
  it('flattens a transcript', () => {
    expect(transcriptToText([{ role: 'model', text: 'Q' }, { role: 'user', text: ' A ' }, { role: 'user', text: '' }])).toBe('Interviewer: Q\nCandidate: A');
  });
});

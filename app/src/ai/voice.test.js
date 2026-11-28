import { describe, expect, it } from 'vitest';
import { cleanForSpeech, formatDuration, pickVoice } from './voice.js';

describe('cleanForSpeech', () => {
  it('strips markdown formatting and summarizes code blocks', () => {
    const raw = '## شرح سريع\nاستخدم `cout` كده:\n```cpp\ncout << "hi";\n```\n> مهم **جداً**';
    expect(cleanForSpeech(raw)).toBe('شرح سريع استخدم cout كده: الكود مكتوب قدامك في الشات. مهم جداً');
  });
});

describe('formatDuration', () => {
  it('formats milliseconds as m:ss', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(9500)).toBe('0:09');
    expect(formatDuration(65000)).toBe('1:05');
  });
});

describe('pickVoice', () => {
  it('prefers Egyptian or Saudi Arabic voice for Arabic text', () => {
    const voices = [
      { lang: 'en-US', name: 'Samantha' },
      { lang: 'ar-SA', name: 'Maged' },
      { lang: 'ar-EG', name: 'Salma' },
    ];
    expect(pickVoice(voices, 'أهلاً يا بشمهندس')?.name).toBe('Salma');
  });

  it('picks English voice for English-only text', () => {
    const voices = [
      { lang: 'ar-EG', name: 'Salma' },
      { lang: 'en-US', name: 'Samantha' },
    ];
    expect(pickVoice(voices, 'Pointers and arrays')?.name).toBe('Samantha');
  });
});

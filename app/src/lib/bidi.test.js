import { describe, it, expect } from 'vitest';
import { bidiSegments } from './bidi.js';

const ltr = s => bidiSegments(s).filter(x => x.ltr).map(x => x.text);
describe('bidiSegments', () => {
  it('keeps the colon outside the Latin run', () => {
    expect(ltr('C++: تثبيت اللغة والأدوات')).toEqual(['C++']);
    expect(bidiSegments('C++: تثبيت')[1].text).toBe(': تثبيت');
  });
  it('isolates consecutive Latin tokens split by a colon separately', () => {
    expect(ltr('أول برنامج C++: cout و cin')).toEqual(['C++', 'cout', 'cin']);
  });
  it('keeps :: and spaces inside one run', () => {
    expect(ltr('استخدم std::vector<int> هنا')).toEqual(['std::vector<int>']);
    expect(ltr('Tell me about yourself')).toEqual(['Tell me about yourself']);
  });
  it('keeps a trailing period outside the run', () => {
    expect(ltr('ده مش رصيد Google.')).toEqual(['Google']);
    expect(bidiSegments('رصيد Google.').at(-1)).toEqual({ text: '.', ltr: false });
  });
  it('leaves Arabic and digits-only text alone', () => {
    expect(ltr('مرحبا بالعالم')).toEqual([]);
    expect(bidiSegments('').length).toBe(0);
  });
});

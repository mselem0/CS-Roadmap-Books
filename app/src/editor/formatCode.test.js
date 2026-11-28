import { describe, expect, it } from 'vitest';
import { formatCodeBlock, normalizeSmartQuotes } from './formatCode.js';

describe('normalizeSmartQuotes', () => {
  it('replaces PDF curly quotes with ASCII quotes', () => {
    expect(normalizeSmartQuotes('cout << “Hello” << ‘!’;')).toBe('cout << "Hello" << \'!\';');
  });
});

describe('formatCodeBlock', () => {
  it('formats unindented C++ with braces and smart quotes', () => {
    const input = [
      'int main()',
      '{',
      'cout << “Every age has a language of its own\\n”;',
      'if (true) {',
      'return 0;',
      '}',
      '}',
    ].join('\n');

    expect(formatCodeBlock(input, 'cpp')).toBe([
      'int main()',
      '{',
      '    cout << "Every age has a language of its own\\n";',
      '    if (true) {',
      '        return 0;',
      '    }',
      '}',
    ].join('\n'));
  });

  it('ignores braces inside strings and comments', () => {
    const input = [
      'int main() {',
      'string s = "} fake { braces"; // { comment }',
      '/* { block } */',
      'return 0;',
      '}',
    ].join('\n');

    expect(formatCodeBlock(input, 'cpp')).toBe([
      'int main() {',
      '    string s = "} fake { braces"; // { comment }',
      '    /* { block } */',
      '    return 0;',
      '}',
    ].join('\n'));
  });

  it('dedents access specifiers and switch cases', () => {
    const input = [
      'class Foo {',
      'public:',
      'int x;',
      '};',
    ].join('\n');

    expect(formatCodeBlock(input, 'cpp')).toBe([
      'class Foo {',
      'public:',
      '    int x;',
      '};',
    ].join('\n'));
  });

  it('preserves Python indentation while fixing smart quotes', () => {
    const input = 'def hi():\n    print(“ok”)  ';
    expect(formatCodeBlock(input, 'python')).toBe('def hi():\n    print("ok")');
  });
});

import { describe, it, expect } from 'vitest';
import { pageKey, roundPt, simplifyPoints, snapLine, hitStroke, detectHoldShape, extractWordAt } from './annotations.js';
import { blank, upgrade, merge } from '../sync/store.js';

describe('annotations geometry helpers', () => {
  it('builds stable page keys', () => {
    expect(pageKey('Study-Volumes/vol1.pdf', 30)).toBe('Study-Volumes/vol1.pdf:30');
    expect(pageKey('', 5)).toBe('vol:5');
  });

  it('clamps and rounds normalized coordinates including optional pressure', () => {
    expect(roundPt([-0.2, 1.4])).toEqual([0, 1]);
    expect(roundPt([0.123456, 0.987654])).toEqual([0.1235, 0.9877]);
    expect(roundPt([0.25, 0.75, 0.6789])).toEqual([0.25, 0.75, 0.68]);
    expect(roundPt([0.25, 0.75, 1.4])).toEqual([0.25, 0.75, 1]);
  });

  it('simplifies dense points while preserving endpoints', () => {
    const pts = [[0.1, 0.1], [0.1005, 0.1005], [0.101, 0.101], [0.3, 0.3], [0.3005, 0.3005], [0.5, 0.5]];
    expect(simplifyPoints(pts, 0.01)).toEqual([[0.1, 0.1], [0.3, 0.3], [0.5, 0.5]]);
    expect(simplifyPoints([[0.1, 0.1], [0.2, 0.2]])).toEqual([[0.1, 0.1], [0.2, 0.2]]);
  });

  it('snaps lines horizontally or vertically along dominant axis', () => {
    expect(snapLine([0.2, 0.3], [0.7, 0.35])).toEqual([0.7, 0.3]);
    expect(snapLine([0.2, 0.3], [0.23, 0.8])).toEqual([0.2, 0.8]);
    expect(snapLine([0.2, 0.3], [0.7, 0.35, 0.65])).toEqual([0.7, 0.3, 0.65]);
  });

  it('detects hold-to-snap line vs closed rectangle', () => {
    const openPts = [[0.1, 0.2], [0.25, 0.22], [0.4, 0.19], [0.6, 0.21]];
    expect(detectHoldShape(openPts)).toEqual({ type: 'line', pts: [[0.1, 0.2], [0.6, 0.21]] });

    const loopPts = [
      [0.2, 0.2], [0.5, 0.21], [0.51, 0.4], [0.21, 0.39], [0.205, 0.21],
    ];
    expect(detectHoldShape(loopPts)).toEqual({ type: 'rect', pts: [[0.2, 0.2], [0.51, 0.4]] });
  });

  it('hits pen, highlight, underline, arrow, and rect strokes accurately', () => {
    const pen = { type: 'pen', pts: [[0.1, 0.1], [0.5, 0.1]] };
    expect(hitStroke(pen, [0.3, 0.11])).toBe(true);
    expect(hitStroke(pen, [0.3, 0.25])).toBe(false);

    const hi = { type: 'highlight', pts: [[0.2, 0.4], [0.6, 0.4]] };
    expect(hitStroke(hi, [0.4, 0.41])).toBe(true);
    expect(hitStroke(hi, [0.4, 0.5])).toBe(false);

    const ul = { type: 'underline', pts: [[0.15, 0.65], [0.75, 0.65]] };
    expect(hitStroke(ul, [0.45, 0.655])).toBe(true);
    expect(hitStroke(ul, [0.45, 0.72])).toBe(false);

    const arrow = { type: 'arrow', pts: [[0.1, 0.2], [0.4, 0.5]] };
    expect(hitStroke(arrow, [0.25, 0.35])).toBe(true);
    expect(hitStroke(arrow, [0.1, 0.5])).toBe(false);

    const rect = { type: 'rect', pts: [[0.2, 0.2], [0.6, 0.6]] };
    expect(hitStroke(rect, [0.4, 0.2])).toBe(true); // top edge
    expect(hitStroke(rect, [0.6, 0.4])).toBe(true); // right edge
    expect(hitStroke(rect, [0.4, 0.4])).toBe(false); // hollow interior

    const boxedHi = { type: 'highlight', boxes: [[0.15, 0.3, 0.4, 0.025]] };
    expect(hitStroke(boxedHi, [0.35, 0.31])).toBe(true);
    expect(hitStroke(boxedHi, [0.35, 0.5])).toBe(false);

    const boxedUl = { type: 'underline', boxes: [[0.15, 0.3, 0.4, 0.025]] };
    expect(hitStroke(boxedUl, [0.35, 0.325])).toBe(true);
    expect(hitStroke(boxedUl, [0.35, 0.4])).toBe(false);
  });

  it('extracts clean English words at text offsets', () => {
    expect(extractWordAt('Object-oriented programming is fun.', 3)).toEqual({
      word: 'Object-oriented',
      start: 0,
      end: 15,
    });
    expect(extractWordAt('Use std::vector, please.', 11)).toEqual({
      word: 'vector',
      start: 9,
      end: 15,
    });
    expect(extractWordAt('12345 !!!', 2)).toBeNull();
  });
});

describe('store annotations & pdfMode sync', () => {
  it('upgrades legacy state with default pdf settings and annotations bag', () => {
    const u = upgrade({ version: 6, settings: { start: '2026-11-01' } });
    expect(u.settings.pdfMode).toBe('single');
    expect(u.settings.pdfZoom).toBe(1);
    expect(u.settings.pdfFilter).toBe('none');
    expect(u.annotations).toEqual({});
  });

  it('merges annotations per page key using newest timestamp u', () => {
    const remote = blank();
    remote.annotations['vol:1'] = { strokes: [{ id: 'a' }], notes: [], bookmarked: false, u: 100 };
    remote.annotations['vol:2'] = { strokes: [{ id: 'r2' }], notes: [], bookmarked: true, u: 300 };

    const local = blank();
    local.annotations['vol:1'] = { strokes: [{ id: 'b' }], notes: [{ id: 'n1', text: 'hi' }], bookmarked: true, u: 200 };
    local.annotations['vol:3'] = { strokes: [{ id: 'l3' }], notes: [], bookmarked: false, u: 150 };

    const merged = merge(remote, local);
    expect(merged.annotations['vol:1'].strokes).toEqual([{ id: 'b' }]);
    expect(merged.annotations['vol:1'].bookmarked).toBe(true);
    expect(merged.annotations['vol:2'].strokes).toEqual([{ id: 'r2' }]);
    expect(merged.annotations['vol:3'].strokes).toEqual([{ id: 'l3' }]);
  });
});

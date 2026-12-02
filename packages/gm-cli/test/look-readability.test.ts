import { describe, expect, it } from 'vitest';

import { parseReadabilityAnswer, readabilityPass } from '../src/look/readability.js';

describe('readability gate', () => {
  it('passes only when value, silhouette, and palette each meet the threshold', () => {
    expect(readabilityPass({ value: 7, silhouette: 8, palette: 9, differences: [] })).toBe(true);
    expect(readabilityPass({ value: 10, silhouette: 6.9, palette: 10, differences: [] })).toBe(false);
  });

  it('parses all three bounded scores and concrete differences', () => {
    expect(
      parseReadabilityAnswer('scores: {"value":8,"silhouette":7,"palette":9,"differences":["dark outline merges"]}'),
    ).toEqual({ value: 8, silhouette: 7, palette: 9, differences: ['dark outline merges'] });
  });

  it('rejects malformed scores', () => {
    expect(() => parseReadabilityAnswer('{"value":11,"silhouette":7,"palette":9,"differences":[]}')).toThrow(
      'invalid scores or differences',
    );
  });
});

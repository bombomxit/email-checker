import { describe, expect, it } from 'vitest';
import { dropIndex } from './use-reorder';

// Hàng giữa cao hơn vì email dài xuống dòng.
const rows = [{ top: 0, bottom: 50 }, { top: 50, bottom: 120 }, { top: 120, bottom: 170 }];

describe('dropIndex', () => {
  it('swaps once the dragged edge passes the middle of the next row', () => {
    expect([dropIndex(rows, 0, 34), dropIndex(rows, 0, 36), dropIndex(rows, 0, 100)]).toEqual([0, 1, 2]);
    expect([dropIndex(rows, 2, -34), dropIndex(rows, 2, -36), dropIndex(rows, 2, -120)]).toEqual([2, 1, 0]);
  });
});

import { describe, expect, it } from 'vitest';
import { emailOf, invalidAddresses, splitAddresses } from './address';

describe('addresses', () => {
  it('splits on commas outside quoted names', () => {
    expect(splitAddresses('"Phạm, Lan" <lan@b.c>, hung@b.c; , mai@b.c')).toEqual(['"Phạm, Lan" <lan@b.c>', 'hung@b.c', 'mai@b.c']);
    expect(splitAddresses(undefined)).toEqual([]);
  });

  it('extracts the address and reports invalid ones', () => {
    expect([emailOf('Lan <lan@b.c>'), emailOf('lan@b.c')]).toEqual(['lan@b.c', 'lan@b.c']);
    expect(invalidAddresses('lan@b.c, hung, Mai <mai@b>')).toEqual(['hung', 'Mai <mai@b>']);
  });
});

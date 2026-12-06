import { describe, expect, it } from 'vitest';
import { groupByBranch, matchesSamity, normalizeSamityCode, pruneSamityIds, samityCodeProblem } from '../model/samity';

describe('samity code', () => {
  it('is upper-cased and loses spaces', () => {
    expect(normalizeSamityCode(' glc 01 ')).toBe('GLC01');
    expect(normalizeSamityCode('glc-01')).toBe('GLC-01');
  });
  it('needs 2-12 capital letters, digits or hyphens', () => {
    expect(samityCodeProblem('')).toBe('required');
    expect(samityCodeProblem('   ')).toBe('required');
    expect(samityCodeProblem('a')).toBe('format');
    expect(samityCodeProblem('AB')).toBeNull();
    expect(samityCodeProblem('glc-01')).toBeNull();
    expect(samityCodeProblem('ABCDEFGHIJKL')).toBeNull();
    expect(samityCodeProblem('ABCDEFGHIJKLM')).toBe('format');
    expect(samityCodeProblem('GLC_01')).toBe('format');
    expect(samityCodeProblem('গলা-০১')).toBe('format');
  });
});

describe('grouping and pruning', () => {
  const list = [
    { id: 'c', branchId: 'b2', code: 'DMK-02' },
    { id: 'a', branchId: 'b1', code: 'GLC-02' },
    { id: 'b', branchId: 'b1', code: 'GLC-01' },
    { id: 'd', branchId: 'b3', code: 'BFL-01' },
  ];
  it('groups by branch in the given branch order, each group by code', () => {
    const g = groupByBranch(list, ['b3', 'b1', 'b2']);
    expect(g.map((x) => x.branchId)).toEqual(['b3', 'b1', 'b2']);
    expect(g[1]!.items.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('leaves out branches without samities and puts unknown branches last', () => {
    expect(groupByBranch(list.filter((x) => x.branchId !== 'b2'), ['b1', 'b2']).map((x) => x.branchId)).toEqual(['b1', 'b3']);
  });
  it('drops the samities of a removed branch and keeps the rest in order', () => {
    expect(pruneSamityIds(['a', 'c', 'd'], list, ['b1', 'b3'])).toEqual(['a', 'd']);
    expect(pruneSamityIds(['a', 'x'], list, ['b1'])).toEqual(['a']);
    expect(pruneSamityIds([], list, ['b1'])).toEqual([]);
  });
});

describe('search', () => {
  const s = { code: 'GLC-01', name: { bn: 'গলাচিপা বাজার সমিতি', en: 'Galachipa Bazar' } };
  it('matches code and both names, ignoring case', () => {
    expect(matchesSamity(s, 'glc')).toBe(true);
    expect(matchesSamity(s, 'BAZAR')).toBe(true);
    expect(matchesSamity(s, 'বাজার')).toBe(true);
    expect(matchesSamity(s, 'dumki')).toBe(false);
    expect(matchesSamity(s, '  ')).toBe(true);
  });
});

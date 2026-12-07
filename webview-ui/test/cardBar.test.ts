import { describe, expect, it } from 'vitest';

import {
  activeFirstOrder,
  agentsNeedingYou,
  cardShortName,
  cardVariant,
  isActiveCardStatus,
  mergeOrder,
  reorderByPointer,
  sameOrder,
} from '../src/components/cardBar.js';

describe('cardVariant', () => {
  it('the showing pane wins over the selected character', () => {
    expect(cardVariant(1, { activeId: 1, focusedId: 1 })).toBe('active');
    expect(cardVariant(2, { activeId: 1, focusedId: 2 })).toBe('focused');
    expect(cardVariant(3, { activeId: 1, focusedId: 2 })).toBe('default');
  });
});

describe('mergeOrder', () => {
  it('keeps the saved order, drops closed agents, appends new ones in creation order', () => {
    expect(mergeOrder([3, 1, 9], [1, 2, 3, 4])).toEqual([3, 1, 2, 4]);
  });

  it('is the live order when nothing was saved', () => {
    expect(mergeOrder([], [5, 6])).toEqual([5, 6]);
  });
});

describe('reorderByPointer', () => {
  // Cards 1..4 laid out 100px apart: midpoints 50, 150, 250, 350.
  const mid = (id: number) => (id - 1) * 100 + 50;

  it('inserts before the first other card whose midpoint is right of the finger', () => {
    expect(reorderByPointer([1, 2, 3, 4], 4, mid, 120)).toEqual([1, 4, 2, 3]);
  });

  it('moves the card last when the finger is past every midpoint', () => {
    expect(reorderByPointer([1, 2, 3, 4], 1, mid, 900)).toEqual([2, 3, 4, 1]);
  });

  it('moves the card first when the finger is left of every midpoint', () => {
    expect(reorderByPointer([1, 2, 3, 4], 3, mid, 0)).toEqual([3, 1, 2, 4]);
  });

  it('skips cards that are not laid out', () => {
    const partial = (id: number) => (id === 2 ? null : mid(id));
    expect(reorderByPointer([1, 2, 3], 1, partial, 200)).toEqual([2, 1, 3]);
  });
});

describe('cardShortName', () => {
  it('keeps the part after the last underscore', () => {
    expect(cardShortName('Agent_sonnet_CODE')).toBe('CODE');
    expect(cardShortName('Local_QWEN')).toBe('QWEN');
  });
  it('shows names without a usable tail whole', () => {
    expect(cardShortName('prototypeRAG')).toBe('prototypeRAG');
    expect(cardShortName('trailing_')).toBe('trailing_');
  });
});

describe('activeFirstOrder', () => {
  it('moves an agent that became active to the front, the rest keep their places', () => {
    expect(activeFirstOrder([1, 2, 3, 4], [1, 2, 3, 4], [3])).toEqual([3, 1, 2, 4]);
  });

  it('leaves an agent that went idle where it is', () => {
    // 3 was promoted earlier and is idle now: nothing became active, nothing moves.
    expect(activeFirstOrder([3, 1, 2, 4], [1, 2, 3, 4], [])).toEqual([3, 1, 2, 4]);
  });

  it('puts several newly active agents in front in the given order', () => {
    expect(activeFirstOrder([1, 2, 3, 4], [1, 2, 3, 4], [4, 2])).toEqual([4, 2, 1, 3]);
  });

  it('drops closed agents, appends new ones, ignores unknown ids', () => {
    expect(activeFirstOrder([3, 1, 9], [1, 2, 3], [7])).toEqual([3, 1, 2]);
    expect(activeFirstOrder([], [1, 2, 3], [2])).toEqual([2, 1, 3]);
  });
});

describe('isActiveCardStatus / sameOrder', () => {
  it('working and attention are active; idle, disconnected and unknown are not', () => {
    expect(isActiveCardStatus('working')).toBe(true);
    expect(isActiveCardStatus('attention')).toBe(true);
    expect(isActiveCardStatus('idle')).toBe(false);
    expect(isActiveCardStatus('disconnected')).toBe(false);
    expect(isActiveCardStatus(null)).toBe(false);
  });

  it('compares element by element', () => {
    expect(sameOrder([1, 2], [1, 2])).toBe(true);
    expect(sameOrder([1, 2], [2, 1])).toBe(false);
    expect(sameOrder([1], [1, 2])).toBe(false);
  });
});

describe('agentsNeedingYou', () => {
  it('keeps only the agents with an open permission prompt, in the given order', () => {
    const status = (id: number) =>
      id === 2 || id === 4 ? 'permission' : id === 3 ? 'active' : null;
    expect(agentsNeedingYou([1, 2, 3, 4], status)).toEqual([2, 4]);
  });

  it('is empty when nobody needs you', () => {
    expect(agentsNeedingYou([1, 2], () => 'waiting')).toEqual([]);
  });
});

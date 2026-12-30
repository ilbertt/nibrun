import { expect, test } from 'bun:test';
import { PROVIDERS as providers } from '@repo/ui/lib/providers';
import {
  nextProvider,
  openingProviderPair,
  reshuffledProviderPairs,
  rollingProviderPairs,
} from '#lib/provider-rotation.ts';

function pairKey(pair: { start: { name: string }; next: { name: string } }) {
  return `${pair.start.name}->${pair.next.name}`;
}

test('the first rolling pair is Claude then ChatGPT, and no pair repeats a provider', () => {
  const pairs = rollingProviderPairs({ providers, random: () => 0 });
  expect(pairs[0]).toEqual(openingProviderPair({ providers }));
  expect(pairs[0]?.start.name).toBe('Claude');
  expect(pairs[0]?.next.name).toBe('ChatGPT');
  expect(pairs).toHaveLength(providers.length * (providers.length - 1));
  expect(new Set(pairs.map(pairKey)).size).toBe(pairs.length);
  for (const pair of pairs) {
    expect(pair.start.name).not.toBe(pair.next.name);
  }
});

test('manual rolls cycle through every provider except the one in the other slot', () => {
  for (const avoid of providers) {
    const available = providers.filter((provider) => provider !== avoid);
    let current = available.at(-1)!;
    for (const expected of available) {
      current = nextProvider({ providers, current, avoid });
      expect(current).toBe(expected);
    }
  }
});

test('a later shuffle still never pairs a provider with itself or repeats the pair just shown', () => {
  const avoid = { start: providers[2]!, next: providers[0]! };
  const pairs = reshuffledProviderPairs({ providers, random: () => 0, avoid });
  expect(pairs[0] && pairKey(pairs[0])).not.toBe(pairKey(avoid));
  expect(new Set(pairs.map(pairKey)).size).toBe(providers.length * (providers.length - 1));
  for (const pair of pairs) {
    expect(pair.start.name).not.toBe(pair.next.name);
  }
});

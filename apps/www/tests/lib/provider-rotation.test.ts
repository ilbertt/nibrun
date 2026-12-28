import { expect, test } from 'bun:test';
import {
  nextProvider,
  openingProviderPair,
  reshuffledProviderPairs,
  rollingProviderPairs,
} from '#lib/provider-rotation.ts';
import { PROVIDERS as providers } from '#lib/providers.ts';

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

test('a manual roll advances only that provider and skips the one already showing', () => {
  expect(nextProvider({ providers, current: providers[1]!, avoid: providers[0]! }).name).toBe(
    'Cursor',
  );
  expect(nextProvider({ providers, current: providers[0]!, avoid: providers[1]! }).name).toBe(
    'Cursor',
  );
  expect(nextProvider({ providers, current: providers[4]!, avoid: providers[0]! }).name).toBe(
    'OpenCode',
  );
  expect(nextProvider({ providers, current: providers.at(-1)!, avoid: providers[0]! }).name).toBe(
    'Claude',
  );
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

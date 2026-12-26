export type Named = { name: string };

export type ProviderPair<Provider extends Named> = { start: Provider; next: Provider };

function providerNamed<Provider extends Named>({
  providers,
  name,
}: {
  providers: Provider[];
  name: string;
}) {
  return providers.find((provider) => provider.name === name)!;
}

export function openingProviderPair<Provider extends Named>({
  providers,
}: {
  providers: Provider[];
}): ProviderPair<Provider> {
  return {
    start: providerNamed({ providers, name: 'Claude' }),
    next: providerNamed({ providers, name: 'ChatGPT' }),
  };
}

function distinctPairs<Provider extends Named>({ providers }: { providers: Provider[] }) {
  return providers.flatMap((start) =>
    providers.filter((next) => next.name !== start.name).map((next) => ({ start, next })),
  );
}

function shuffle<Item>({ items, random }: { items: Item[]; random: () => number }) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = shuffled[index]!;
    shuffled[index] = shuffled[swap]!;
    shuffled[swap] = current;
  }
  return shuffled;
}

function samePair<Provider extends Named>({
  pair,
  other,
}: {
  pair: ProviderPair<Provider>;
  other: ProviderPair<Provider>;
}) {
  return pair.start.name === other.start.name && pair.next.name === other.next.name;
}

export function rollingProviderPairs<Provider extends Named>({
  providers,
  random,
}: {
  providers: Provider[];
  random: () => number;
}): ProviderPair<Provider>[] {
  const opening = openingProviderPair({ providers });
  const rest = distinctPairs({ providers }).filter((pair) => !samePair({ pair, other: opening }));
  return [opening, ...shuffle({ items: rest, random })];
}

export function nextProvider<Provider extends Named>({
  providers,
  current,
  avoid,
}: {
  providers: Provider[];
  current: Provider;
  avoid: Provider;
}): Provider {
  const start = providers.findIndex((provider) => provider.name === current.name);
  for (let step = 1; step <= providers.length; step += 1) {
    const candidate = providers[(start + step) % providers.length]!;
    if (candidate.name !== avoid.name) {
      return candidate;
    }
  }
  return current;
}

export function reshuffledProviderPairs<Provider extends Named>({
  providers,
  random,
  avoid,
}: {
  providers: Provider[];
  random: () => number;
  avoid: ProviderPair<Provider>;
}): ProviderPair<Provider>[] {
  const pairs = shuffle({ items: distinctPairs({ providers }), random });
  const repeat = pairs.findIndex((pair) => samePair({ pair, other: avoid }));
  if (repeat === 0 && pairs.length > 1) {
    const current = pairs[0]!;
    pairs[0] = pairs[1]!;
    pairs[1] = current;
  }
  return pairs;
}

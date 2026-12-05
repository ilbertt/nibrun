import { MCP_PATH, WWW_TAGLINE } from '@repo/global-constants';
import { Button } from '@repo/ui/components/button';
import {
  ClaudeMark,
  CursorMark,
  GeminiMark,
  GitHubCopilotMark,
  OpenAIMark,
} from '@repo/ui/custom/agent-marks';
import { useEffect, useState } from 'react';

import { DASHBOARD_ORIGIN } from '#lib/dashboard-origin.ts';

const PROVIDERS = [
  { name: 'ChatGPT', Mark: OpenAIMark },
  { name: 'Claude', Mark: ClaudeMark },
  { name: 'Cursor', Mark: CursorMark },
  { name: 'Gemini CLI', Mark: GeminiMark },
  { name: 'GitHub Copilot', Mark: GitHubCopilotMark },
];
const PAIR_COUNT = PROVIDERS.length * (PROVIDERS.length - 1);
const ROTATION_INTERVAL_MS = 3600;

function providerPair(turn: number) {
  const start = turn % PROVIDERS.length;
  const offset = 1 + Math.floor(turn / PROVIDERS.length);
  return { start: PROVIDERS[start]!, next: PROVIDERS[(start + offset) % PROVIDERS.length]! };
}

const OPENING_PAIR = providerPair(0);

function ProviderName({
  openingName,
  provider,
}: {
  openingName: string;
  provider: (typeof PROVIDERS)[number];
}) {
  return (
    <span className="relative inline-flex align-bottom font-semibold text-foreground">
      <span
        aria-hidden="true"
        className="invisible inline-flex items-center gap-[0.3em] before:size-[1.1em]"
      >
        {openingName}
      </span>
      <span className="absolute start-0 top-0 inline-flex w-max overflow-hidden">
        <span
          key={provider.name}
          className="provider-name inline-flex items-center gap-[0.3em] [&>svg]:size-[1.1em]"
        >
          <provider.Mark />
          {provider.name}
        </span>
      </span>
    </span>
  );
}

export function Hero() {
  const [index, setIndex] = useState(0);
  const pair = providerPair(index);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    function syncRotation() {
      window.clearInterval(timer);
      if (!preference.matches) {
        timer = window.setInterval(
          () => setIndex((current) => (current + 1) % PAIR_COUNT),
          ROTATION_INTERVAL_MS,
        );
      }
    }
    syncRotation();
    preference.addEventListener('change', syncRotation);
    return () => {
      window.clearInterval(timer);
      preference.removeEventListener('change', syncRotation);
    };
  }, []);

  return (
    <div className="flex w-full flex-col items-center gap-4 text-center">
      <h1 className="text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
        {WWW_TAGLINE}
      </h1>
      <p className="flex flex-col items-center text-[0.9375rem] text-muted-foreground min-[23rem]:text-lg">
        <span className="whitespace-nowrap">
          Start in <ProviderName openingName={OPENING_PAIR.start.name} provider={pair.start} />
        </span>
        <span className="whitespace-nowrap">
          Keep building in{' '}
          <ProviderName openingName={OPENING_PAIR.next.name} provider={pair.next} />
        </span>
      </p>
      <Button size="lg" render={<a href={`${DASHBOARD_ORIGIN}${MCP_PATH}`} />}>
        Connect your AI
      </Button>
    </div>
  );
}

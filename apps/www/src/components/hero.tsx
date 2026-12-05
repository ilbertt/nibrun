import { MCP_PATH, WWW_SITE, WWW_TAGLINE } from '@repo/global-constants';
import { Button } from '@repo/ui/components/button';
import { PauseIcon, PlayIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import { DASHBOARD_ORIGIN } from '#lib/dashboard-origin.ts';

const PROVIDERS = ['ChatGPT', 'Claude', 'Cursor', 'Gemini CLI', 'GitHub Copilot'];
const PAIR_COUNT = PROVIDERS.length * (PROVIDERS.length - 1);
const ROTATION_INTERVAL_MS = 3600;

function providerPair(turn: number) {
  const start = turn % PROVIDERS.length;
  const offset = 1 + Math.floor(turn / PROVIDERS.length);
  return { start: PROVIDERS[start]!, next: PROVIDERS[(start + offset) % PROVIDERS.length]! };
}

function ProviderName({ name }: { name: string }) {
  return (
    <span className="inline-grid overflow-hidden text-left align-bottom font-semibold text-foreground">
      {PROVIDERS.map((provider) => (
        <span
          key={provider}
          aria-hidden={provider !== name}
          className={`col-start-1 row-start-1 ${provider === name ? 'provider-name' : 'invisible'}`}
        >
          {provider}.
        </span>
      ))}
    </span>
  );
}

export function Hero() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const pair = providerPair(index);

  useEffect(() => {
    if (paused) {
      return;
    }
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
  }, [paused]);

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <h1 className="text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
        {WWW_TAGLINE}
      </h1>
      <div className="flex items-center gap-1">
        <p className="flex flex-wrap justify-center gap-x-2 text-lg text-muted-foreground">
          <span className="whitespace-nowrap">
            Start in <ProviderName name={pair.start} />
          </span>
          <span className="whitespace-nowrap">
            Keep building in <ProviderName name={pair.next} />
          </span>
        </p>
        <button
          type="button"
          className="rounded-full p-1.5 text-muted-foreground hover:text-foreground motion-reduce:hidden"
          aria-label={paused ? 'Resume provider rotation' : 'Pause provider rotation'}
          onClick={() => setPaused((current) => !current)}
        >
          {paused ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
        </button>
      </div>
      <p className="max-w-md text-pretty text-muted-foreground">{WWW_SITE.description}</p>
      <Button size="lg" render={<a href={`${DASHBOARD_ORIGIN}${MCP_PATH}`} />}>
        Connect your AI
      </Button>
    </div>
  );
}

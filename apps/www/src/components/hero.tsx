import { trackEvent } from '@repo/analytics';
import { MCP_PATH, WWW_TAGLINE } from '@repo/global-constants';
import { Button } from '@repo/ui/components/button';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';

import chatgptIcon from '#assets/providers/chatgpt.svg';
import claudeIcon from '#assets/providers/claude.svg';
import cursorIcon from '#assets/providers/cursor.svg';
import cursorDarkIcon from '#assets/providers/cursor-dark.svg';
import geminiCliIcon from '#assets/providers/gemini-cli.png';
import copilotIcon from '#assets/providers/github-copilot.png';
import { DASHBOARD_ORIGIN } from '#lib/dashboard-origin.ts';
import {
  nextProvider,
  openingProviderPair,
  reshuffledProviderPairs,
  rollingProviderPairs,
} from '#lib/provider-rotation.ts';

const PROVIDERS = [
  { name: 'ChatGPT', icon: chatgptIcon },
  { name: 'Claude', icon: claudeIcon },
  { name: 'Cursor', icon: cursorIcon, darkIcon: cursorDarkIcon },
  { name: 'Gemini CLI', icon: geminiCliIcon },
  { name: 'GitHub Copilot', icon: copilotIcon },
];
const ROTATION_INTERVAL_MS = 2400;
const OPENING_PAIR = openingProviderPair({ providers: PROVIDERS });

function trackConnectAgent(): void {
  trackEvent({ name: 'connect_agent_clicked', data: {} });
}

function ProviderName({
  provider,
  onRoll,
}: {
  provider: (typeof PROVIDERS)[number];
  onRoll: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onRoll}
      aria-label={`Roll ${provider.name}`}
      className="inline-flex cursor-pointer appearance-none items-center overflow-hidden border-0 bg-transparent p-0 align-bottom font-[inherit] font-semibold text-[length:inherit] text-foreground"
    >
      <span key={provider.name} className="provider-name inline-flex items-center gap-[0.3em]">
        <picture className="scheme-light-dark size-[1.1em] shrink-0">
          {provider.darkIcon && (
            <source media="(prefers-color-scheme: dark)" srcSet={provider.darkIcon} />
          )}
          <img
            className="size-full object-contain"
            src={provider.icon}
            alt=""
            width={24}
            height={24}
          />
        </picture>
        {provider.name}
      </span>
    </button>
  );
}

export function Hero() {
  const sequence = useRef([OPENING_PAIR]);
  const index = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const motion = useRef<MediaQueryList | undefined>(undefined);
  const [pair, setPair] = useState(OPENING_PAIR);

  function advance() {
    const next = index.current + 1;
    if (next < sequence.current.length) {
      index.current = next;
      setPair(sequence.current[next] ?? OPENING_PAIR);
      return;
    }
    const shown = sequence.current[index.current] ?? OPENING_PAIR;
    sequence.current = reshuffledProviderPairs({
      providers: PROVIDERS,
      random: Math.random,
      avoid: shown,
    });
    index.current = 0;
    setPair(sequence.current[0] ?? OPENING_PAIR);
  }

  function schedule(preference: MediaQueryList) {
    window.clearInterval(timer.current);
    if (!preference.matches) {
      timer.current = window.setInterval(advance, ROTATION_INTERVAL_MS);
    }
  }

  useEffect(() => {
    sequence.current = rollingProviderPairs({ providers: PROVIDERS, random: Math.random });
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    motion.current = preference;
    function syncRotation() {
      schedule(preference);
    }
    syncRotation();
    preference.addEventListener('change', syncRotation);
    return () => {
      window.clearInterval(timer.current);
      preference.removeEventListener('change', syncRotation);
    };
  }, []);

  function roll({ side }: { side: 'start' | 'next' }) {
    setPair((current) => {
      const avoid = side === 'start' ? current.next : current.start;
      return {
        ...current,
        [side]: nextProvider({ providers: PROVIDERS, current: current[side], avoid }),
      };
    });
    if (motion.current) {
      schedule(motion.current);
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-10 text-center">
      <div className="flex flex-col items-center gap-10">
        <h1 className="text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
          {WWW_TAGLINE}
        </h1>
        <div className="flex w-full flex-col items-center gap-1.5 text-center text-lg text-muted-foreground sm:gap-2 sm:text-2xl">
          <span>Start in</span>
          <ProviderName provider={pair.start} onRoll={() => roll({ side: 'start' })} />
          <span>Keep building in</span>
          <ProviderName provider={pair.next} onRoll={() => roll({ side: 'next' })} />
        </div>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Button
          size="lg"
          nativeButton={false}
          render={<a href={`${DASHBOARD_ORIGIN}${MCP_PATH}`} />}
          onClick={trackConnectAgent}
          onAuxClick={(event) => {
            if (event.button === 1) {
              trackConnectAgent();
            }
          }}
        >
          Connect your agent
        </Button>
        <Button variant="outline" size="lg" nativeButton={false} render={<Link to="/drop" />}>
          Drag & drop
        </Button>
      </div>
    </div>
  );
}

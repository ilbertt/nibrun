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
const ROTATION_INTERVAL_MS = 3600;
const OPENING_PAIR = openingProviderPair({ providers: PROVIDERS });

function widestProviderName() {
  let widest = PROVIDERS[0]!.name;
  for (const provider of PROVIDERS) {
    if (provider.name.length > widest.length) {
      widest = provider.name;
    }
  }
  return widest;
}

const WIDEST_NAME = widestProviderName();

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
      </span>
    </span>
  );
}

function RotatingName({ provider }: { provider: (typeof PROVIDERS)[number] }) {
  return (
    <>
      <span className="sm:hidden">
        <ProviderName openingName={provider.name} provider={provider} />
      </span>
      <span className="hidden whitespace-nowrap sm:inline">
        <ProviderName openingName={WIDEST_NAME} provider={provider} />
      </span>
    </>
  );
}


export function Hero() {
  const sequence = useRef([OPENING_PAIR]);
  const [index, setIndex] = useState(0);
  const pair = sequence.current[index] ?? OPENING_PAIR;

  useEffect(() => {
    sequence.current = rollingProviderPairs({ providers: PROVIDERS, random: Math.random });
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    function syncRotation() {
      window.clearInterval(timer);
      if (!preference.matches) {
        timer = window.setInterval(() => {
          setIndex((current) => {
            const next = current + 1;
            if (next < sequence.current.length) {
              return next;
            }
            const shown = sequence.current[current] ?? OPENING_PAIR;
            sequence.current = reshuffledProviderPairs({
              providers: PROVIDERS,
              random: Math.random,
              avoid: shown,
            });
            return 0;
          });
        }, ROTATION_INTERVAL_MS);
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
    <div className="flex w-full flex-col items-center gap-10 text-center">
      <div className="flex flex-col items-center gap-10">
        <h1 className="text-balance font-semibold text-4xl tracking-tight sm:text-5xl">
          {WWW_TAGLINE}
        </h1>
        <p className="flex max-w-full flex-col items-center gap-1.5 text-muted-foreground text-lg sm:gap-2 sm:text-2xl">
          <span className="max-w-full">
            Start in <RotatingName provider={pair.start} />
          </span>
          <span className="max-w-full sm:whitespace-nowrap">
            Keep building in <RotatingName provider={pair.next} />
          </span>
        </p>
        <p className="max-w-md text-balance text-muted-foreground text-sm sm:text-base">
          Publish a live web app with a real database from any AI you already use. Open source,
          instant HTTPS link, and full export anytime.
        </p>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Button
          size="lg"
          nativeButton={false}
          render={<a href={`${DASHBOARD_ORIGIN}${MCP_PATH}`} />}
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

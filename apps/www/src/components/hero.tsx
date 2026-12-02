import { recordEntry, trackEvent } from '@repo/analytics';
import { Button } from '@repo/ui/components/button';
import { Card } from '@repo/ui/components/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@repo/ui/components/dialog';
import { Textarea } from '@repo/ui/components/textarea';
import { Link } from '@tanstack/react-router';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  File,
  NotebookPen,
  Paperclip,
  SquareDashedMousePointer,
} from 'lucide-react';
import { useState } from 'react';
import { BinaryDrop } from '#components/binary-drop.tsx';
import { APPS, appDeployPath, type CatalogApp } from '#lib/apps.ts';

const examples = [
  { topic: 'Notes', prompt: 'A private place for my notes', slug: 'memos', icon: NotebookPen },
  { topic: 'Files', prompt: 'Share files with a friend', slug: 'picoshare', icon: Paperclip },
  { topic: 'Bookmarks', prompt: 'Save bookmarks for later', slug: 'shiori', icon: Bookmark },
] as const;

const commonWords = new Set(
  'a an and app apps for i in me my of on place the to want with'.split(' '),
);

function lookup(query: string) {
  const request = query.trim().toLowerCase();
  const example = examples.find((item) => item.prompt.toLowerCase() === request);
  const words = request.split(/\W+/).filter((word) => word && !commonWords.has(word));
  const exact = APPS.find(
    (app) => app.slug === example?.slug || app.title.toLowerCase() === request,
  );
  if (exact) {
    return exact;
  }
  function relevance(app: CatalogApp) {
    const description = `${app.title} ${app.subtitle} ${app.category}`.toLowerCase();
    return words.filter((word) => description.includes(word)).length;
  }
  return APPS.map((app) => ({ app, score: relevance(app) }))
    .filter((item) => item.score > 0)
    .sort((...[first, second]) => second.score - first.score)[0]?.app;
}

function Result({ app }: { app: CatalogApp | undefined }) {
  if (!app) {
    return (
      <Card className="canvas-result">
        <h2>No matching app yet</h2>
        <p>Try a different search or explore the full catalog.</p>
        <Button variant="outline" render={<Link to="/apps" search={{ category: undefined }} />}>
          Browse apps <ArrowRight />
        </Button>
      </Card>
    );
  }
  const Icon = examples.find((example) => example.slug === app.slug)?.icon ?? File;
  return (
    <Card className="canvas-result">
      <div className="canvas-result-meta">
        <Icon size={16} /> {app.category}
      </div>
      <h2>{app.title}</h2>
      <p>{app.subtitle}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          render={<a href={appDeployPath(app)} />}
          onClick={() => {
            recordEntry({ entry_source: 'preset', preset_slug: app.slug });
            trackEvent({
              name: 'deploy_cta_clicked',
              data: { cta_placement: 'preset', preset_slug: app.slug },
            });
          }}
        >
          Run {app.title} <ArrowUpRight />
        </Button>
        <Button variant="ghost" render={<Link to="/apps/$slug" params={{ slug: app.slug }} />}>
          Details
        </Button>
      </div>
    </Card>
  );
}

export function Hero() {
  const [query, setQuery] = useState<string>(examples[0].prompt);
  const [app, setApp] = useState(() => lookup(examples[0].prompt));
  function submit() {
    setApp(lookup(query));
  }
  return (
    <section className="launch-board canvas-surface">
      <div className="launch-layout">
        <div className="launch-start">
          <h1 className="canvas-heading">
            What do you
            <br />
            want to <em>run?</em>
          </h1>
          <p className="launch-intro">Find a small app to make your own, or bring one you built.</p>
          <form
            className="launch-composer"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <Textarea
              aria-label="Describe the app you want to run"
              rows={2}
              placeholder="Find an app for…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <div className="launch-composer-actions">
              <Dialog>
                <DialogTrigger render={<Button type="button" size="sm" variant="ghost" />}>
                  <Paperclip /> Upload binary
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Upload your app</DialogTitle>
                    <DialogDescription>
                      Choose your compiled binary to continue to deployment.
                    </DialogDescription>
                  </DialogHeader>
                  <BinaryDrop />
                </DialogContent>
              </Dialog>
              <Button
                type="submit"
                size="icon-lg"
                aria-label="Find an app"
                disabled={!query.trim()}
              >
                <ArrowUp />
              </Button>
            </div>
          </form>
          <div className="launch-suggestions">
            {examples.map((item) => (
              <Button
                key={item.slug}
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery(item.prompt);
                  setApp(lookup(item.prompt));
                }}
              >
                <item.icon />
                {item.topic}
              </Button>
            ))}
          </div>
        </div>
        <div className="launch-match" aria-live="polite">
          <div className="launch-connector" aria-hidden="true">
            <svg viewBox="0 0 125 86">
              <title>Connection</title>
              <path d="M2 80C82 87 27 9 111 13m-10-9 12 9-12 8" />
            </svg>
          </div>
          <div className="launch-selection">
            <span className="launch-selection-label">
              <SquareDashedMousePointer size={13} /> App match
            </span>
            <Result app={app} />
          </div>
        </div>
      </div>
    </section>
  );
}

const USUAL = [
  'Locked to one AI',
  'Locked to one editor',
  'A database to provision',
  'A URL to set up',
  'Files that vanish on the next update',
  'No way to take the app with you',
];

const OUTCOMES = [
  'Any AI you already use',
  'A live HTTPS link',
  'A database and files that stay',
  'The whole app, exported, anytime',
];

export function WhatItActuallyNeeds() {
  return (
    <section className="flex w-full flex-col gap-10 border-border/60 border-t py-16 sm:py-20">
      <div className="flex max-w-2xl flex-col gap-4">
        <h2 className="font-semibold text-2xl tracking-tight sm:text-3xl">
          A live app should not be stuck in one tool.
        </h2>
        <p className="text-pretty text-muted-foreground">
          Build a live web app with a real database from Claude, ChatGPT, or Cursor — or drop a
          single binary. Every app gets an HTTPS link, persistent storage, and full export. Open
          source.
        </p>
      </div>
      <div className="grid gap-10 sm:grid-cols-2 sm:gap-0">
        <div className="flex flex-col gap-4 sm:pr-10">
          <h3 className="text-muted-foreground text-sm">What usually happens</h3>
          <ul className="flex flex-col gap-3">
            {USUAL.map((item) => (
              <li
                key={item}
                className="text-muted-foreground/70 line-through decoration-2 decoration-destructive/70"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-4 sm:border-border/60 sm:border-l sm:pl-10 lg:pl-16">
          <h3 className="text-muted-foreground text-sm">What you get</h3>
          <ul className="flex flex-col gap-3">
            {OUTCOMES.map((item) => (
              <li key={item} className="font-medium text-lg text-primary">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

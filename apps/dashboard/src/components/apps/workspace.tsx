import { Button } from '@repo/ui/components/button';
import { Card } from '@repo/ui/components/card';
import { AppWindow, Clock3, Globe2, MousePointer2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';

export function WorkspaceHeading({ action }: { action: ReactNode }) {
  return (
    <header className="workspace-heading">
      <h1 className="canvas-heading">
        Your <em>workspace.</em>
      </h1>
      {action}
    </header>
  );
}

type WorkspaceItem = {
  id: string;
  name: string;
  icon: ReactNode;
  status: ReactNode;
  address: ReactNode;
  changed: string;
  manage: ReactNode;
};

export function Workspace({ items }: { items: readonly WorkspaceItem[] }) {
  const [picked, setPicked] = useState<string>();
  const current = items.find((item) => item.id === picked) ?? items[0];
  if (!current) {
    return null;
  }
  return (
    <section className="workspace-board canvas-surface">
      <div className="workspace-switcher">
        <h2>
          <AppWindow size={16} />
          Your apps <span>{items.length}</span>
        </h2>
        <div className="workspace-options">
          {items.map((item) => (
            <Button
              key={item.id}
              variant="ghost"
              aria-pressed={item.id === current.id}
              onClick={() => setPicked(item.id)}
            >
              {item.icon}
              <span className="truncate">{item.name}</span>
            </Button>
          ))}
        </div>
      </div>
      <div className="workspace-selection" aria-live="polite">
        <span className="workspace-flag">
          <MousePointer2 size={12} /> Selected app
        </span>
        <Card className="workspace-note">
          <div>{current.status}</div>
          <h3>{current.name}</h3>
          <div className="workspace-url">
            <Globe2 size={16} />
            {current.address}
          </div>
          <div className="workspace-note-footer">
            {current.manage}
            <span>
              <Clock3 size={13} /> Updated {current.changed}
            </span>
          </div>
        </Card>
      </div>
    </section>
  );
}

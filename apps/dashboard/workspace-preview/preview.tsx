import { Badge } from '@repo/ui/components/badge';
import { Button } from '@repo/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@repo/ui/components/dialog';
import { BrandMark } from '@repo/ui/custom/brand-mark';
import { ArrowLeft, ArrowUpRight, Bookmark, NotebookPen, Paperclip } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import { Workspace, WorkspaceHeading } from '../src/components/apps/workspace.tsx';
import '../src/styles.css';

const samples = [
  { name: 'Recipe notebook', hostname: 'notes.example.com', status: 'Running', icon: NotebookPen },
  { name: 'Shared files', hostname: 'files.example.com', status: 'Sleeping', icon: Paperclip },
  { name: 'Reading list', hostname: 'links.example.com', status: 'Running', icon: Bookmark },
];

function Preview() {
  return (
    <>
      <header className="flex h-16 items-center justify-between border-border/50 border-b bg-card px-6">
        <BrandMark />
        <Button variant="ghost" render={<a href="/" />}>
          <ArrowLeft /> Homepage
        </Button>
      </header>
      <main className="workspace-page mx-auto max-w-7xl">
        <WorkspaceHeading action={<Badge variant="secondary">Preview · sample apps</Badge>} />
        <Workspace
          items={samples.map((sample) => ({
            id: sample.hostname,
            name: sample.name,
            icon: <sample.icon />,
            status: <Badge variant="outline">{sample.status}</Badge>,
            address: <code>{sample.hostname}</code>,
            changed: 'Today, 10:42',
            manage: (
              <Dialog>
                <DialogTrigger render={<Button />}>
                  Inspect app <ArrowUpRight />
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>{sample.name}</DialogTitle>
                    <DialogDescription>
                      Sample deployment in the Cloudflare design preview.
                    </DialogDescription>
                  </DialogHeader>
                  <code>{sample.hostname}</code>
                  <Badge variant="outline">{sample.status}</Badge>
                </DialogContent>
              </Dialog>
            ),
          }))}
        />
      </main>
    </>
  );
}
const container = document.getElementById('app');
if (container) {
  createRoot(container).render(<Preview />);
}

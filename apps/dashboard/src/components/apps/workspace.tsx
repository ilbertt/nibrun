import { Card } from '@repo/ui/components/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@repo/ui/components/table';
import type { ReactNode } from 'react';

export function WorkspaceHeading({ action }: { action: ReactNode }) {
  return (
    <header className="workspace-heading">
      <h1>
        Your <span className="brand-highlight">apps</span>
      </h1>
      {action}
    </header>
  );
}

type WorkspaceItem = {
  id: string;
  name: ReactNode;
  icon: ReactNode;
  status: ReactNode;
  address: ReactNode;
  changed: string;
};

export function Workspace({ items }: { items: readonly WorkspaceItem[] }) {
  return (
    <Card className="app-directory">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>App</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last change</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.id}>
              <TableCell>
                <div className="app-identity">
                  <span className="app-icon-well">{item.icon}</span>
                  <div className="min-w-0">
                    <div className="app-name">{item.name}</div>
                    <div className="app-address">{item.address}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell>{item.status}</TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                <span className="hidden max-[640px]:inline">Updated </span>
                {item.changed}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

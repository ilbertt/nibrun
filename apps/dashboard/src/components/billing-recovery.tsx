import { unwrap } from '@repo/api-client/unwrap';
import { Button } from '@repo/ui/components/button';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { api } from '#lib/api.ts';
import { useSession } from '#lib/hooks/use-session.ts';

const RECOVERY_REFRESH_MS = 15_000;

async function fetchRecoveryStatus() {
  const billing = unwrap(await api.api.billing.get());
  return billing.recoveryStatus ?? null;
}

async function openBillingPortal() {
  const { url } = unwrap(await api.api.billing.portal.post());
  window.location.assign(url);
}

export function BillingRecovery() {
  const session = useSession();
  const ownerId = session?.user.isAnonymous ? undefined : session?.user.id;
  const recovery = useQuery({
    queryKey: ['billing-recovery', ownerId],
    queryFn: fetchRecoveryStatus,
    enabled: Boolean(ownerId),
    refetchInterval: (query) => (query.state.data ? RECOVERY_REFRESH_MS : false),
  });
  const portal = useMutation({ mutationFn: openBillingPortal });
  if (!ownerId || !recovery.data) {
    return null;
  }
  const pastDue = recovery.data === 'past_due';
  return (
    <aside aria-label="Subscription" className="border-b bg-muted/40">
      <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-3 md:px-6">
        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="text-sm">
            <p className="font-medium">
              {pastDue ? 'Your payment is overdue' : 'Your subscription is paused'}
            </p>
            <p className="text-muted-foreground">
              {pastDue
                ? 'Pay the outstanding invoice in Polar to restore paid access.'
                : 'Open Polar to review your subscription and resume paid access.'}
            </p>
            {portal.isError && (
              <p role="alert" className="text-destructive">
                Could not open Polar. Please try again.
              </p>
            )}
          </div>
          <Button size="sm" disabled={portal.isPending} onClick={() => portal.mutate()}>
            {portal.isPending
              ? 'Opening Polar…'
              : pastDue
                ? 'Resolve payment'
                : 'Manage subscription'}
          </Button>
        </div>
      </div>
    </aside>
  );
}

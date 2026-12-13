import { Button } from '@repo/ui/components/button';
import { Link, useLocation } from '@tanstack/react-router';
import { PaidAppFeatureRequestForm } from '#components/apps/paid-app-feature-request-form.tsx';
import { useSessionIdentity } from '#lib/hooks/use-session-identity.ts';
import { SessionIdentity } from '#lib/session-identity.ts';

export function CustomDomainRequest() {
  const identity = useSessionIdentity();
  const here = useLocation({ select: (location) => location.href });
  return (
    <div className="flex flex-col items-start gap-3">
      <p>Custom domains are a paid feature. Request a higher limit to add another domain.</p>
      <p className="text-muted-foreground">
        Sending a request does not change your limit or charge you.
      </p>
      {identity === SessionIdentity.WithAccount ? (
        <PaidAppFeatureRequestForm
          requestType="custom-domain"
          confirmation="Thanks! We recorded your request for custom domains on this app."
        />
      ) : (
        <Button render={<Link to="/login" search={{ redirect: here }} />}>
          Sign in to send a request
        </Button>
      )}
    </div>
  );
}

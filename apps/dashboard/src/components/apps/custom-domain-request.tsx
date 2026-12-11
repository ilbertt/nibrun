import { CUSTOM_DOMAIN_PRICING_NOTICE } from '@repo/global-constants';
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
      <p>{CUSTOM_DOMAIN_PRICING_NOTICE}</p>
      <p className="text-muted-foreground">
        Sending a request does not enable custom domains or charge you.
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

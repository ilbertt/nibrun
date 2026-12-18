import { Button } from '@repo/ui/components/button';
import { FieldError } from '@repo/ui/components/field';
import { Spinner } from '@repo/ui/components/spinner';
import { usePaidAppFeatureRequest } from '#lib/hooks/use-paid-app-feature-request.ts';

export function PaidAppFeatureRequestForm({
  requestType,
  confirmation,
}: {
  requestType: Parameters<typeof usePaidAppFeatureRequest>[0];
  confirmation: string;
}) {
  const form = usePaidAppFeatureRequest(requestType);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        form.submit();
      }}
    >
      {form.saved ? (
        <p role="status">{confirmation}</p>
      ) : (
        <Button type="submit" disabled={form.pending}>
          {form.pending && <Spinner />}
          Send request
        </Button>
      )}
      {form.error !== undefined && <FieldError role="alert">{form.error}</FieldError>}
    </form>
  );
}

import { SignInProvider } from '@repo/api-constants';
import { Button } from '@repo/ui/components/button';
import { Field, FieldError } from '@repo/ui/components/field';
import { GithubMark } from '@repo/ui/custom/github-mark';
import { GoogleMark } from '@repo/ui/custom/google-mark';
import { AgentIdMark } from '#icons/agent-id-mark.tsx';
import { useSignIn } from '#lib/hooks/use-sign-in.ts';
import { Route as LoginRoute } from '#routes/(auth)/login.tsx';
import { Route as IndexRoute } from '#routes/(dashboard)/index.tsx';

const providerMarks = {
  [SignInProvider.GitHub]: GithubMark,
  [SignInProvider.Google]: GoogleMark,
  [SignInProvider.AgentID]: AgentIdMark,
};

export function SocialSignInButtons() {
  const { redirect, reason } = LoginRoute.useSearch();
  const signIn = useSignIn({ callbackURL: redirect ?? IndexRoute.to, reason: reason ?? 'login' });

  return (
    <Field data-invalid={signIn.isError || undefined}>
      {Object.entries(SignInProvider).map(([name, provider]) => {
        const Mark = providerMarks[provider];
        return (
          <Button
            key={provider}
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => signIn.mutate(provider)}
            disabled={signIn.isPending}
          >
            <Mark />
            {signIn.isPending && signIn.variables === provider
              ? 'Redirecting…'
              : `Continue with ${name}`}
          </Button>
        );
      })}
      {signIn.isError && <FieldError>Could not start sign-in. Please try again.</FieldError>}
    </Field>
  );
}

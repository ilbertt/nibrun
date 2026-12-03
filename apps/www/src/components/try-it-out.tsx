import { trackEvent } from '@repo/analytics';
import { DEPLOY_PRESET_SLUGS } from '@repo/deploy-link';
import { AgentPrompt } from '@repo/ui/custom/agent-prompt';
import { DeployPresetRoller } from '@repo/ui/custom/deploy-preset-roller';
import { Link } from '@tanstack/react-router';

export function TryItOut() {
  return (
    <section className="flex w-full flex-col items-center gap-3">
      <p className="text-center text-muted-foreground">
        Copy the starter prompt into your AI and tell it what you want to make.
      </p>
      <AgentPrompt
        onCopied={() =>
          trackEvent({
            name: 'agent_prompt_copied',
            data: { preset_slug: undefined, purpose: 'create-app' },
          })
        }
      />
      <p className="mt-4 text-muted-foreground text-sm">Or start with an existing app</p>
      <DeployPresetRoller
        presets={DEPLOY_PRESET_SLUGS}
        linkToShown={() => <Link to="/apps" search={{ category: undefined }} />}
        linkToPreset={undefined}
      />
    </section>
  );
}

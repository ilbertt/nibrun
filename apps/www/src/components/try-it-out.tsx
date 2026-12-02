import { trackEvent } from '@repo/analytics';
import { Button } from '@repo/ui/components/button';
import { AgentPrompt } from '@repo/ui/custom/agent-prompt';
import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';

export function TryItOut() {
  return (
    <div className="launch-actions">
      <Button variant="ghost" render={<Link to="/apps" search={{ category: undefined }} />}>
        Browse the app library <ArrowRight />
      </Button>
      <div>
        <AgentPrompt
          onCopied={() =>
            trackEvent({
              name: 'agent_prompt_copied',
              data: { preset_slug: undefined, purpose: 'create-app' },
            })
          }
        />
      </div>
    </div>
  );
}

import { AGENT_FUNNEL_WINDOW_MINUTES } from '#agent-funnel-events.ts';

const MILLISECONDS_PER_MINUTE = 60_000;
const WINDOW = AGENT_FUNNEL_WINDOW_MINUTES * MILLISECONDS_PER_MINUTE;

export type AgentClick = {
  readonly clickId: string;
  readonly browserId: string | null;
  readonly at: Date;
};

export type AgentBinding = AgentClick & { readonly ownerId: string };
export type AccountOutcome = { readonly ownerId: string; readonly at: Date };
export type McpAppOutcome = AccountOutcome & { readonly appId: string };

type BoundClick = {
  readonly click: AgentClick;
  readonly ownerId: string;
  readonly boundAt: Date;
};

function inWindow({ start, end }: { start: Date; end: Date }): boolean {
  return end >= start && end.getTime() - start.getTime() <= WINDOW;
}

function indexClicks(clicks: readonly AgentClick[]) {
  const firstClick = new Map<string, AgentClick>();
  const ambiguous = new Set<string>();
  for (const click of clicks) {
    const first = firstClick.get(click.clickId);
    if (first && first.browserId !== click.browserId) {
      ambiguous.add(click.clickId);
    }
    if (!first || click.at < first.at) {
      firstClick.set(click.clickId, click);
    }
  }
  return { firstClick, ambiguous };
}

function attributionByOwner({
  clicks,
  bindings,
}: {
  clicks: readonly AgentClick[];
  bindings: readonly AgentBinding[];
}) {
  const { firstClick, ambiguous } = indexClicks(clicks);
  const bindingByClick = new Map<string, BoundClick>();
  for (const binding of bindings) {
    const click = firstClick.get(binding.clickId);
    if (
      !click?.browserId ||
      click.browserId !== binding.browserId ||
      !inWindow({ start: click.at, end: binding.at })
    ) {
      continue;
    }
    const previous = bindingByClick.get(binding.clickId);
    if (previous && previous.ownerId !== binding.ownerId) {
      ambiguous.add(binding.clickId);
    }
    if (!previous || binding.at < previous.boundAt) {
      bindingByClick.set(binding.clickId, { click, ownerId: binding.ownerId, boundAt: binding.at });
    }
  }

  const byOwner = new Map<string, BoundClick[]>();
  for (const binding of bindingByClick.values()) {
    if (ambiguous.has(binding.click.clickId)) {
      continue;
    }
    const owner = byOwner.get(binding.ownerId) ?? [];
    owner.push(binding);
    byOwner.set(binding.ownerId, owner);
  }
  for (const owner of byOwner.values()) {
    owner.sort(compareClicks);
  }
  return { clicks: firstClick.size, byOwner };
}

/* biome-ignore lint/complexity/useMaxParams: Array.sort comparator */
function compareClicks(first: BoundClick, second: BoundClick): number {
  return (
    second.click.at.getTime() - first.click.at.getTime() ||
    first.click.clickId.localeCompare(second.click.clickId)
  );
}

function count({ attributed, total }: { attributed: number; total: number }) {
  return { attributed, unattributed: total - attributed };
}

export function summarizeAgentFunnels({
  clicks,
  bindings,
  accounts,
  deployments,
  mcpApps,
}: {
  clicks: readonly AgentClick[];
  bindings: readonly AgentBinding[];
  accounts: readonly AccountOutcome[];
  deployments: readonly AccountOutcome[];
  mcpApps: readonly McpAppOutcome[];
}) {
  const attribution = attributionByOwner({ clicks, bindings });
  const signups = new Map<string, { at: Date; binding: BoundClick }>();
  for (const account of accounts) {
    const binding = attribution.byOwner
      .get(account.ownerId)
      ?.find(({ click }) => inWindow({ start: click.at, end: account.at }));
    if (binding) {
      signups.set(account.ownerId, { at: account.at, binding });
    }
  }
  const activated = deployments.filter(({ ownerId, at }) => {
    const signup = signups.get(ownerId);
    return signup && signup.binding.boundAt <= at && inWindow({ start: signup.at, end: at });
  });

  const mcpClicks = new Set<string>();
  let matchedApps = 0;
  for (const app of mcpApps) {
    const binding = attribution.byOwner
      .get(app.ownerId)
      ?.find(
        ({ click, boundAt }) => boundAt <= app.at && inWindow({ start: click.at, end: app.at }),
      );
    if (binding) {
      matchedApps += 1;
      mcpClicks.add(binding.click.clickId);
    }
  }

  return {
    clicks: attribution.clicks,
    signupToFirstDeploy: {
      accountCreated: count({ attributed: signups.size, total: accounts.length }),
      firstDeploymentActivated: count({ attributed: activated.length, total: deployments.length }),
    },
    clickToMcpApp: {
      clicksWithCreation: mcpClicks.size,
      mcpAppCreated: count({ attributed: matchedApps, total: mcpApps.length }),
    },
  };
}

import { expect, test } from 'bun:test';
import { type AgentBinding, type AgentClick, summarizeAgentFunnels } from '#agent-funnel-report.ts';

function at(value: string): Date {
  return new Date(`2026-01-01T${value}:00Z`);
}

test('a new account can activate in the second hour while a returning MCP owner can convert without signup', () => {
  const signupClick = { clickId: 'new-click', browserId: 'browser-a', at: at('10:00') };
  const returningClick = { clickId: 'returning-click', browserId: 'browser-b', at: at('10:30') };
  const report = summarizeAgentFunnels({
    clicks: [signupClick, { ...signupClick, at: at('10:02') }, returningClick],
    bindings: [
      { ...signupClick, ownerId: 'new', at: at('11:00') },
      { ...returningClick, ownerId: 'returning', at: at('10:40') },
      { ...returningClick, ownerId: 'returning', at: at('10:45') },
    ],
    accounts: [{ ownerId: 'new', at: at('11:00') }],
    deployments: [{ ownerId: 'new', at: at('12:00') }],
    mcpApps: [
      { ownerId: 'returning', appId: 'one', at: at('11:20') },
      { ownerId: 'returning', appId: 'two', at: at('11:30') },
    ],
  });
  expect(report).toEqual({
    clicks: 2,
    signupToFirstDeploy: {
      accountCreated: { attributed: 1, unattributed: 0 },
      firstDeploymentActivated: { attributed: 1, unattributed: 0 },
    },
    clickToMcpApp: {
      clicksWithCreation: 1,
      mcpAppCreated: { attributed: 2, unattributed: 0 },
    },
  });
});

test('different browsers, conflicting accounts, and late or missing bindings stay unattributed', () => {
  const clicks: AgentClick[] = ['different', 'conflict', 'late', 'early', 'nobinding'].map(
    (clickId) => ({ clickId, browserId: 'browser', at: at('10:00') }),
  );
  const bindings: AgentBinding[] = [
    { clickId: 'different', browserId: 'other', ownerId: 'different', at: at('10:15') },
    { clickId: 'conflict', browserId: 'browser', ownerId: 'one', at: at('10:20') },
    { clickId: 'conflict', browserId: 'browser', ownerId: 'two', at: at('10:25') },
    { clickId: 'late', browserId: 'browser', ownerId: 'late', at: at('11:01') },
    { clickId: 'early', browserId: 'browser', ownerId: 'early', at: at('10:41') },
  ];
  const report = summarizeAgentFunnels({
    clicks,
    bindings,
    accounts: [],
    deployments: [],
    mcpApps: ['different', 'one', 'two', 'late', 'early', 'nobinding'].map((ownerId) => ({
      appId: ownerId,
      ownerId,
      at: at('10:40'),
    })),
  });
  expect(report.clickToMcpApp).toEqual({
    clicksWithCreation: 0,
    mcpAppCreated: { attributed: 0, unattributed: 6 },
  });
});

test('outcomes after their step deadline are reported separately from matched outcomes', () => {
  const click = { clickId: 'click', browserId: 'browser', at: at('10:00') };
  const report = summarizeAgentFunnels({
    clicks: [click],
    bindings: [{ ...click, ownerId: 'owner', at: at('10:20') }],
    accounts: [{ ownerId: 'owner', at: at('10:15') }],
    deployments: [{ ownerId: 'owner', at: at('11:16') }],
    mcpApps: [{ ownerId: 'owner', appId: 'app', at: at('11:01') }],
  });
  expect(report.signupToFirstDeploy).toEqual({
    accountCreated: { attributed: 1, unattributed: 0 },
    firstDeploymentActivated: { attributed: 0, unattributed: 1 },
  });
  expect(report.clickToMcpApp).toEqual({
    clicksWithCreation: 0,
    mcpAppCreated: { attributed: 0, unattributed: 1 },
  });
});

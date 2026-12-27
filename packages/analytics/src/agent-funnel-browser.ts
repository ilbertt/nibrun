import { BASE_DOMAIN } from '@repo/global-constants';
import {
  AGENT_FUNNEL_BINDING,
  AGENT_FUNNEL_CLICK,
  AGENT_FUNNEL_WINDOW_MINUTES,
} from '#agent-funnel-events.ts';
import { analyticsSite } from '#page.ts';
import { trackEvent } from '#track-event.ts';
import { analyticsAccountId, trackingAllowed } from '#tracker.ts';

const COOKIE_NAME = 'nibrun_agent_click';
const CLICK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SECONDS_PER_MINUTE = 60;

export function recordConnectAgentClick(): void {
  if (!trackingAllowed() || analyticsSite(window.location.hostname) !== 'www') {
    return;
  }
  const clickId = crypto.randomUUID();
  try {
    // biome-ignore lint/suspicious/noDocumentCookie: An asynchronous store could lose the write during navigation.
    document.cookie = `${COOKIE_NAME}=${clickId}; Domain=${BASE_DOMAIN}; Path=/; Max-Age=${AGENT_FUNNEL_WINDOW_MINUTES * SECONDS_PER_MINUTE}; Secure; SameSite=Lax`;
  } catch (error) {
    if (!(error instanceof DOMException)) {
      throw error;
    }
    // A browser blocking the cookie can still contribute an unattributed click.
  }
  trackEvent({ name: AGENT_FUNNEL_CLICK, data: { click_id: clickId } });
}

export function bindConnectAgentClick(): void {
  if (
    !trackingAllowed() ||
    analyticsSite(window.location.hostname) !== 'dashboard' ||
    !analyticsAccountId()
  ) {
    return;
  }
  const clickId = readClickId();
  if (clickId) {
    trackEvent({ name: AGENT_FUNNEL_BINDING, data: { click_id: clickId } });
  }
}

function readClickId(): string | undefined {
  try {
    const cookie = document.cookie.split('; ').find((part) => part.startsWith(`${COOKIE_NAME}=`));
    const value = cookie?.slice(COOKIE_NAME.length + 1);
    return value && CLICK_ID.test(value) ? value : undefined;
  } catch (error) {
    if (error instanceof DOMException) {
      return undefined;
    }
    throw error;
  }
}

import {
  ALWAYS_ON_LIMIT_REACHED_CODE,
  APP_QUOTA_EXCEEDED_CODE,
  CUSTOM_DOMAIN_LIMIT_REACHED_CODE,
  MEMORY_LIMIT_REACHED_CODE,
} from '@repo/api-constants';
import type { AppQuotaExceededResponse } from '#lib/api/app-quota.ts';
import { ConflictError, ForbiddenError } from '#lib/errors.ts';

export class AlwaysOnLimitReachedError extends ConflictError {
  constructor() {
    super('No always-on slots available on this plan.');
  }

  override get response() {
    return { error: this.message, code: ALWAYS_ON_LIMIT_REACHED_CODE } as const;
  }
}

export class MemoryLimitReachedError extends ConflictError {
  constructor(message = 'Not enough additional memory available on this account.') {
    super(message);
  }

  override get response() {
    return { error: this.message, code: MEMORY_LIMIT_REACHED_CODE } as const;
  }
}

export class CustomDomainLimitReachedError extends ForbiddenError {
  constructor() {
    super('This app has reached its custom domain limit.');
  }

  override get response() {
    return { error: this.message, code: CUSTOM_DOMAIN_LIMIT_REACHED_CODE } as const;
  }
}

export class AppQuotaExceededError extends ForbiddenError {
  readonly appsAllowed: number;

  constructor(allowed: number) {
    super(overAppQuota(allowed));
    this.appsAllowed = allowed;
  }

  override get response(): AppQuotaExceededResponse {
    return { error: this.message, code: APP_QUOTA_EXCEEDED_CODE, appsAllowed: this.appsAllowed };
  }
}

/**
 * Names the limit rather than the shortfall: someone reading this is looking at a number they did
 * not choose and cannot see anywhere else, and "you have 3" answers that where "you have 0 left"
 * only restates the refusal.
 */
export function overAppQuota(allowed: number): string {
  return allowed === 0
    ? 'This account cannot create apps.'
    : `This account can have ${allowed} app${allowed === 1 ? '' : 's'}.`;
}

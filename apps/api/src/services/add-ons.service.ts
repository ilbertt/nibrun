import { PRICING_PLANS } from '@repo/global-constants';
import { accountCapacity } from '#lib/account-plan.ts';
import { allocatedCapacity, billingUnits, monthlyPrice } from '#lib/add-ons.ts';
import type { AddOnChange, AddOns } from '#lib/api/billing.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { BadGatewayError, ConflictError, NotFoundError } from '#lib/errors.ts';
import type { PolarConfig } from '#lib/polar/config.ts';
import { purchasedAddOns } from '#lib/polar/purchases.ts';
import type { AddOnsRepositoryContract, PurchaseState } from '#repositories/add-ons.repository.ts';
import type { PolarRepositoryContract, PolarSubscription } from '#repositories/polar.repository.ts';
import { Service } from '#services/service.ts';

type Provider = {
  polar: PolarRepositoryContract;
  products: PolarConfig['products'];
};
type Request = { ownerId: OwnerId; change: AddOnChange };

function sameMix({ current, expected }: { current: AddOns; expected: AddOns }) {
  return current.alwaysOn === expected.alwaysOn && current.memoryMib === expected.memoryMib;
}

function checkCapacity({ state, change }: { state: PurchaseState; change: AddOnChange }) {
  const { billing, purchased, complimentary } = accountCapacity(state);
  if (
    billing.subscription?.status !== 'active' ||
    billing.planId !== change.planId ||
    billing.subscription.cancelAtPeriodEnd ||
    !sameMix({ current: purchased, expected: change.expected }) ||
    monthlyPrice(change).monthlyUsd !== change.monthlyUsd
  ) {
    throw new ConflictError('Refresh the account and confirm the current price.');
  }
  const used = allocatedCapacity(state.allocations);
  if (
    used.memoryMib > complimentary.memoryMib + change.addOns.memoryMib ||
    used.alwaysOn >
      PRICING_PLANS[change.planId].alwaysOn + complimentary.alwaysOn + change.addOns.alwaysOn
  ) {
    throw new ConflictError('Release allocated capacity before removing add-ons.');
  }
}

type Edit = Request & Provider & { state: PurchaseState };

function verifySubscription({ edit, row }: { edit: Edit; row: PolarSubscription }) {
  const { subscription } = edit.state;
  if (
    row.id !== subscription.polar_subscription_id ||
    row.customer_id !== subscription.polar_customer_id ||
    row.customer.external_id !== edit.ownerId ||
    row.product_id !== edit.products[edit.change.planId]
  ) {
    throw new BadGatewayError('Polar subscription mismatch.');
  }
  if (
    row.status !== 'active' ||
    !row.current_period_end ||
    Date.parse(row.current_period_end) <= Date.now() ||
    (row.ends_at && Date.parse(row.ends_at) <= Date.now()) ||
    row.pending_update
  ) {
    throw new ConflictError('This subscription cannot be changed right now.');
  }
}

async function applyChange(edit: Edit) {
  const { polar, change, state } = edit;
  const subscriptionId = state.subscription.polar_subscription_id;
  const row = await polar.subscription(subscriptionId);
  verifySubscription({ edit, row });
  const current = purchasedAddOns({
    selected: row,
    planId: change.planId,
    previous: state.subscription,
  });
  if (row.cancel_at_period_end || !sameMix({ current, expected: change.expected })) {
    throw new ConflictError('The subscription changed. Refresh the account.');
  }
  const units = billingUnits(change);
  if (!units) {
    return polar.cancelAtRenewal(subscriptionId);
  }
  if (sameMix({ current, expected: change.addOns })) {
    return row;
  }
  // Polar changes metadata and quantity separately. Recording the mix first lets a
  // webhook recover an invoiced change even if the PATCH response never reaches us.
  const staged = await polar.setMix({ subscription: row, addOns: change.addOns });
  verifySubscription({ edit, row: staged });
  if (staged.units !== row.units || staged.cancel_at_period_end) {
    throw new ConflictError('The subscription changed while updating add-ons.');
  }
  return units === row.units ? staged : polar.updateUnits({ subscriptionId, units });
}

async function confirm(edit: Edit) {
  const { change, state } = edit;
  checkCapacity({ state, change });
  const selected = await applyChange(edit);
  verifySubscription({ edit, row: selected });
  const previous = state.subscription;
  const current = purchasedAddOns({ selected, planId: change.planId, previous });
  const cancel = billingUnits(change) === 0;
  if (
    !selected.current_period_end ||
    selected.cancel_at_period_end !== cancel ||
    !sameMix({ current, expected: cancel ? change.expected : change.addOns })
  ) {
    throw new BadGatewayError('Unconfirmed Polar purchase.');
  }
  return {
    ...previous,
    purchased_always_on: current.alwaysOn,
    purchased_memory_mib: current.memoryMib,
    current_period_end: new Date(selected.current_period_end),
    ends_at: selected.ends_at ? new Date(selected.ends_at) : null,
    cancel_at_period_end: cancel,
    observed_at: new Date(),
  };
}

export class AddOnsService extends Service {
  constructor(private readonly deps: (Provider & { purchases: AddOnsRepositoryContract }) | null) {
    super();
  }

  async replace(request: Request) {
    const deps = this.deps;
    if (!deps) {
      throw new NotFoundError();
    }
    await deps.purchases.change({
      ownerId: request.ownerId,
      confirm: (state) => confirm({ ...request, ...deps, state }),
    });
  }
}

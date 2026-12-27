import { billingUnits, isPlainFree } from '#lib/add-ons.ts';
import type { BillingPatch, BillingSelection } from '#lib/api/billing.ts';
import type { OwnerId } from '#lib/api/identifiers.ts';
import { matchesSelection, projectBilling } from '#lib/billing-change.ts';
import { BadGatewayError, ConflictError, NotFoundError } from '#lib/errors.ts';
import type { PolarConfig } from '#lib/polar/config.ts';
import { purchasedAddOns } from '#lib/polar/purchases.ts';
import type { AddOnsRepositoryContract, PurchaseState } from '#repositories/add-ons.repository.ts';
import type { PolarRepositoryContract, PolarSubscription } from '#repositories/polar.repository.ts';
import type { SubscriptionRow } from '#repositories/subscriptions.repository.ts';
import { Service } from '#services/service.ts';

type Provider = {
  polar: PolarRepositoryContract;
  products: PolarConfig['products'];
};
type Request = { ownerId: OwnerId; change: BillingPatch };
type Edit = Provider & {
  ownerId: OwnerId;
  previous: SubscriptionRow;
  target: ReturnType<typeof projectBilling>;
};

function verifySubscription({
  edit,
  row,
  selection,
}: {
  edit: Edit;
  row: PolarSubscription;
  selection: BillingSelection;
}) {
  const { previous } = edit;
  if (
    row.id !== previous.polar_subscription_id ||
    row.customer_id !== previous.polar_customer_id ||
    row.customer.external_id !== edit.ownerId ||
    row.product_id !== edit.products[selection.planId]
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
  const addOns = purchasedAddOns({ selected: row, planId: selection.planId, previous });
  if (!matchesSelection({ current: { planId: selection.planId, addOns }, expected: selection })) {
    throw new ConflictError('The subscription changed. Refresh the account.');
  }
}

async function currentSubscription(edit: Edit) {
  const row = await edit.polar.subscription(edit.previous.polar_subscription_id);
  verifySubscription({ edit, row, selection: edit.target.expected });
  if (row.cancel_at_period_end) {
    throw new ConflictError('Cancellation is already scheduled.');
  }
  return row;
}

async function applyChange(edit: Edit) {
  const { polar, target } = edit;
  const subscription = await currentSubscription(edit);
  if (target.cancelAtPeriodEnd) {
    return polar.cancelAtRenewal(subscription.id);
  }
  if (matchesSelection({ current: target, expected: target.expected })) {
    return subscription;
  }
  const switching = target.planId !== target.expected.planId;
  // Persist the mix first so a webhook can recover a paid change after a lost invoice response.
  const staged = await polar.setMix({
    subscription,
    addOns: target.addOns,
    productId: switching ? edit.products[target.planId] : undefined,
  });
  const units = billingUnits(target);
  if (switching || units === subscription.units) {
    return staged;
  }
  verifySubscription({ edit, row: staged, selection: target.expected });
  if (staged.cancel_at_period_end) {
    throw new ConflictError('The subscription changed while updating add-ons.');
  }
  return polar.updateUnits({ subscriptionId: subscription.id, units });
}

async function project(input: Parameters<typeof projectBilling>[0]) {
  const target = projectBilling(input);
  if (
    target.planId !== target.expected.planId &&
    !target.cancelAtPeriodEnd &&
    target.limits.apps !== null &&
    (await input.state.exceedsAppLimit(target.limits.apps))
  ) {
    throw new ConflictError('Suspend excess apps before switching to Free with add-ons.');
  }
  return target;
}

async function confirm(edit: Edit) {
  const { target, previous } = edit;
  const selected = await applyChange(edit);
  const selection = target.cancelAtPeriodEnd ? target.expected : target;
  verifySubscription({ edit, row: selected, selection });
  if (!selected.current_period_end || selected.cancel_at_period_end !== target.cancelAtPeriodEnd) {
    throw new BadGatewayError('Unconfirmed Polar purchase.');
  }
  return {
    ...previous,
    plan_id: selection.planId,
    purchased_always_on: selection.addOns.alwaysOn,
    purchased_memory_mib: selection.addOns.memoryMib,
    current_period_end: new Date(selected.current_period_end),
    ends_at: selected.ends_at ? new Date(selected.ends_at) : null,
    cancel_at_period_end: selected.cancel_at_period_end,
    observed_at: new Date(),
  };
}

export class BillingChangesService extends Service {
  constructor(private readonly deps: (Provider & { purchases: AddOnsRepositoryContract }) | null) {
    super();
  }

  async patch({ ownerId, change }: Request) {
    const deps = this.deps;
    if (!deps) {
      throw new NotFoundError();
    }
    const { products, purchases } = deps;
    if (change.preview) {
      const state = await purchases.read(ownerId);
      const target = await project({ state, change, products });
      if (state.subscription && !target.checkoutRequired && !isPlainFree(target.expected)) {
        await currentSubscription({ ...deps, ownerId, previous: state.subscription, target });
      }
      return target;
    }
    await purchases.change({
      ownerId,
      async confirm(state: PurchaseState) {
        const target = await project({ state, change, products });
        return confirm({ ...deps, ownerId, previous: state.subscription, target });
      },
    });
    return null;
  }
}

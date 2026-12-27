import { accountCapacity, selectionLimits } from '#lib/account-plan.ts';
import { allocatedCapacity, billingUnits, monthlyPrice } from '#lib/add-ons.ts';
import type { BillingPatch, BillingSelection } from '#lib/api/billing.ts';
import { BadRequestError, ConflictError } from '#lib/errors.ts';
import type { PolarConfig } from '#lib/polar/config.ts';
import type { BillingState } from '#repositories/add-ons.repository.ts';

export function matchesSelection({
  current,
  expected,
}: {
  current: BillingSelection;
  expected: BillingSelection;
}) {
  return (
    current.planId === expected.planId &&
    current.addOns.alwaysOn === expected.addOns.alwaysOn &&
    current.addOns.memoryMib === expected.addOns.memoryMib
  );
}

function checkSwitch({ current, target }: { current: BillingSelection; target: BillingSelection }) {
  if (current.planId === target.planId || !billingUnits(target)) {
    return;
  }
  if (target.planId === 'free' || current.planId === 'free') {
    throw new ConflictError(
      'Cancel the current subscription before switching to or from add-ons only.',
    );
  }
  // Polar processes product and quantity changes as separate invoices.
  if (billingUnits(current) !== billingUnits(target)) {
    throw new ConflictError('Change the plan and the number of paid extras in separate requests.');
  }
}

function checkConfirmation({
  change,
  current,
  monthlyUsd,
}: {
  change: BillingPatch;
  current: BillingSelection;
  monthlyUsd: number;
}) {
  if (change.preview) {
    return;
  }
  if (
    !matchesSelection({ current, expected: change.expected }) ||
    monthlyUsd !== change.monthlyUsd
  ) {
    throw new ConflictError('Refresh the account and confirm the current price.');
  }
}

export function projectBilling({
  state,
  change,
  products,
}: {
  state: BillingState;
  change: BillingPatch;
  products: PolarConfig['products'];
}) {
  if (!change.planId && !change.addOns) {
    throw new BadRequestError('Specify a plan or add-ons.');
  }
  const { billing, purchased } = accountCapacity(state);
  const expected = { planId: billing.planId, addOns: purchased };
  const target = {
    planId: change.planId ?? billing.planId,
    addOns: { ...purchased, ...change.addOns },
  };
  const price = monthlyPrice(target);
  checkConfirmation({ change, current: expected, monthlyUsd: price.monthlyUsd });
  const checkoutRequired = !billing.subscription;
  if (
    billing.subscription &&
    (billing.subscription.status !== 'active' || billing.subscription.cancelAtPeriodEnd)
  ) {
    throw new ConflictError('This subscription cannot be changed right now.');
  }
  if (checkoutRequired && !change.preview) {
    throw new ConflictError('Start a subscription through checkout first.');
  }
  if (billingUnits(target) && !products[target.planId]) {
    throw new ConflictError('This product is not configured.');
  }
  if (!checkoutRequired) {
    checkSwitch({ current: expected, target });
  }
  const limits = selectionLimits({ ...target, benefits: state.benefits });
  const used = allocatedCapacity(state.allocations);
  if (used.memoryMib > limits.extraMemoryMib || used.alwaysOn > limits.alwaysOn) {
    throw new ConflictError('Release allocated capacity before removing add-ons.');
  }
  return {
    ...price,
    expected,
    limits,
    checkoutRequired,
    cancelAtPeriodEnd: !checkoutRequired && !billingUnits(target),
  };
}

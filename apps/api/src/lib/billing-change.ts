import { accountCapacity, selectionLimits } from '#lib/account-plan.ts';
import { allocatedCapacity, billingUnits, isPlainFree, monthlyPrice } from '#lib/add-ons.ts';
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
  if (current.planId === target.planId || isPlainFree(target)) {
    return;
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

function editableCapacity(state: BillingState) {
  const capacity = accountCapacity(state);
  if (capacity.recoveryStatus) {
    throw new ConflictError('Manage your existing subscription in the billing portal.');
  }
  return capacity;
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
  const { billing, purchased } = editableCapacity(state);
  const expected = { planId: billing.planId, addOns: purchased };
  const target = {
    planId: change.planId ?? billing.planId,
    addOns: { ...purchased, ...change.addOns },
  };
  const price = monthlyPrice(target);
  checkConfirmation({ change, current: expected, monthlyUsd: price.monthlyUsd });
  const plainFree = isPlainFree(target);
  const checkoutRequired = !billing.subscription && !plainFree;
  if (
    billing.subscription &&
    (billing.subscription.status !== 'active' || billing.subscription.cancelAtPeriodEnd)
  ) {
    throw new ConflictError('This subscription cannot be changed right now.');
  }
  if (!billing.subscription && !change.preview) {
    throw new ConflictError('Start a subscription through checkout first.');
  }
  if (!plainFree && !products[target.planId]) {
    throw new ConflictError('This product is not configured.');
  }
  if (billing.subscription) {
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
    cancelAtPeriodEnd: billing.subscription !== null && plainFree,
  };
}

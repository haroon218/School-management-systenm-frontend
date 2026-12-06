import { PRODUCT_MODULES, inPlan } from '../../../shared/data/modules';
import type { PlanOffer, Subscription } from './subscription.models';

const PLANS: PlanOffer[] = [
  {
    code: 'starter',
    name: 'Starter',
    price_monthly_minor: 4900,
    price_yearly_minor: 49000,
    currency: 'USD',
    limits: { students: 500, branches: 1, storage_mb: 5120, sms_credits: 1000 },
    features: ['M00', 'M01', 'M02', 'M03', 'M04', 'M06', 'M07', 'M08', 'M12', 'M23'],
  },
  {
    code: 'growth',
    name: 'Growth',
    price_monthly_minor: 14900,
    price_yearly_minor: 149000,
    currency: 'USD',
    limits: { students: 2000, branches: 5, storage_mb: 51200, sms_credits: 5000 },
    features: 'M00 M01 M02 M03 M04 M05 M06 M07 M08 M09 M10 M11 M12 M13 M14 M22 M23 M24'.split(' '),
  },
  {
    code: 'enterprise',
    name: 'Enterprise',
    price_monthly_minor: 0,
    price_yearly_minor: 0,
    currency: 'USD',
    limits: { students: -1, branches: -1, storage_mb: -1, sms_credits: -1 },
    features: ['*'],
  },
];

/** Greenfield on Growth, billed yearly. */
export function demoSubscription(now = new Date()): Subscription {
  const renews = new Date(now.getFullYear(), now.getMonth() + 7, 1);
  return {
    status: 'active',
    trial_ends_at: null,
    plan: structuredClone(PLANS[1]),
    billing_cycle: 'yearly',
    subscription_status: 'active',
    current_period_end: renews.toISOString().slice(0, 10),
    usage: [
      { key: 'students', used: 1248, limit: 2000 },
      { key: 'branches', used: 2, limit: 5 },
      { key: 'storage_mb', used: 18842, limit: 51200 },
      { key: 'sms_credits', used: 4310, limit: 5000 },
    ],
    staff: 86,
    plans: structuredClone(PLANS),
    // Growth, plus the campus-life modules (M15–M21) switched on as add-ons.
    modules: PRODUCT_MODULES.map((m) => {
      const plan = !!m.core || inPlan(PLANS[1].features, m.code);
      return { code: m.code, name: m.name, core: !!m.core, in_plan: plan, enabled: true };
    }),
  };
}

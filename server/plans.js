// Plans, AI credit costs and limits. The server is the only place these are enforced.
// Change the numbers here; the app reads them back through /api/me.

export const PLANS = {
  free: {
    id: 'free',
    label: 'Gratis',
    monthlyCredits: 20,
    dailyActions: 15
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    monthlyCredits: 600,
    // Fair-use cap so a leaked account cannot drain the AI budget in a day.
    dailyActions: 80
  }
};

// Credits charged per AI action. The browser names the action; unknown names are refused.
export const ACTION_COSTS = {
  roadmap: 5,
  vision_roadmaps_insight: 3,
  global_insight: 2,
  vision_insight: 2,
  phase_insight: 1,
  refine_step: 1
};

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Start of the current calendar month and day in Asia/Jakarta, as UTC Dates, plus the next reset. */
export function usageWindow(now = new Date()) {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = wib.getUTCMonth();
  const d = wib.getUTCDate();
  return {
    monthStart: new Date(Date.UTC(y, m, 1) - WIB_OFFSET_MS),
    nextMonthStart: new Date(Date.UTC(y, m + 1, 1) - WIB_OFFSET_MS),
    dayStart: new Date(Date.UTC(y, m, d) - WIB_OFFSET_MS)
  };
}

/** 'pro' only while the paid period is running; everything else is 'free'. */
export function effectivePlan(user, now = new Date()) {
  if (user?.plan === 'pro' && (!user.plan_expires_at || new Date(user.plan_expires_at) > now)) return 'pro';
  return 'free';
}

/**
 * Which plan and how many days a Lynk.id order grants.
 * LYNK_PRODUCT_PLANS: JSON list, e.g. [{"match":"Bulanan","days":30},{"match":"Lifetime","days":null}]
 * matched case-insensitively against the product titles. Unmatched orders use
 * LYNK_DEFAULT_PLAN_DAYS (empty = lifetime).
 */
export function planGrantForProducts(titles, env) {
  let rules = [];
  try {
    rules = JSON.parse(env.LYNK_PRODUCT_PLANS || '[]');
  } catch {
    console.warn('[lynk] LYNK_PRODUCT_PLANS bukan JSON yang valid, diabaikan.');
  }
  const haystack = titles.join(' | ').toLowerCase();
  for (const rule of Array.isArray(rules) ? rules : []) {
    if (rule?.match && haystack.includes(String(rule.match).toLowerCase())) {
      return { plan: 'pro', days: rule.days == null || rule.days === '' ? null : Number(rule.days) };
    }
  }
  const fallback = String(env.LYNK_DEFAULT_PLAN_DAYS ?? '').trim();
  return { plan: 'pro', days: fallback ? Number(fallback) : null };
}

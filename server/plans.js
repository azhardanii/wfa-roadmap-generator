// Credit rules. Ara is free forever; only AI actions spend credits.
// The server is the only place these are enforced. Change the numbers here.

export const CREDITS = {
  // Given once when an account is created.
  welcome: 15,
  // Each calendar month (WIB) the balance is topped up to this number if it is lower.
  monthlyFree: 5,
  // Fair-use cap on AI actions per day, so a leaked account cannot drain the AI budget.
  dailyActions: 60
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

/** Start of the current calendar month and day in Asia/Jakarta, as UTC Dates, plus the next month. */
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

/**
 * How many credits a Lynk.id order adds.
 * LYNK_CREDIT_PACKS: JSON list matched case-insensitively against product titles,
 *   e.g. [{"match":"Paket Starter","credits":50},{"match":"Paket Pro","credits":200}]
 * Otherwise a number followed by "kredit" in the title is used ("100 Kredit Ara" -> 100).
 * Quantity multiplies the credits. Returns 0 when nothing matches.
 */
export function creditsForOrder(items, env) {
  let rules = [];
  try {
    rules = JSON.parse(env.LYNK_CREDIT_PACKS || '[]');
  } catch {
    console.warn('[lynk] LYNK_CREDIT_PACKS bukan JSON yang valid, diabaikan.');
  }
  let total = 0;
  for (const item of items) {
    const title = String(item?.title || '');
    const qty = Math.max(1, Number(item?.qty) || 1);
    const rule = (Array.isArray(rules) ? rules : []).find((r) => r?.match && title.toLowerCase().includes(String(r.match).toLowerCase()));
    let credits = rule ? Number(rule.credits) || 0 : 0;
    if (!rule) {
      const m = title.match(/(\d[\d.]*)\s*kredit/i);
      credits = m ? Number(m[1].replace(/\./g, '')) : 0;
    }
    total += credits * qty;
  }
  return total;
}

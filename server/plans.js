// Credit rules. Ara is free forever; only AI actions spend credits.
// The server is the only place these are enforced. Change the numbers here.

export const CREDITS = {
  // Given once when an account is created.
  welcome: 15,
  // Each calendar month (WIB) the balance is topped up to this number if it is lower.
  monthlyFree: 5,
  // Fair-use cap on AI actions per day, so a leaked account cannot drain the AI budget.
  dailyActions: 60,
  onboardingBonus: 25,
  lowBalance: 5
};

// Credits charged per AI action. The browser names the action; unknown names are refused.
export const ACTION_COSTS = {
  roadmap: 5,
  global_insight: 10,
  vision_roadmaps_insight: 3,
  reschedule: 3,
  vision_insight: 2,
  phase_insight: 1,
  refine_step: 1
};

// In-app credit purchase (Lynk.id API). 1 credit = Rp100; bigger packs are cheaper.
export const CREDIT_PRICING = {
  pricePerCredit: 100,
  packs: [
    { id: 'p100', credits: 100, price: 10000 },
    { id: 'p500', credits: 500, price: 45000 },
    { id: 'p1000', credits: 1000, price: 90000 }
  ],
  // Custom amount, charged at pricePerCredit.
  custom: { min: 100, max: 20000, step: 10 }
};

/** Credits and price for a pack id, or for a custom credit amount. Throws a message on bad input. */
export function quoteCredits({ packId, credits }) {
  if (packId && packId !== 'custom') {
    const pack = CREDIT_PRICING.packs.find((p) => p.id === packId);
    if (!pack) throw new Error('Paket Energy tidak dikenal.');
    return { pack: pack.id, credits: pack.credits, price: pack.price };
  }
  const n = Math.floor(Number(credits));
  const { min, max, step } = CREDIT_PRICING.custom;
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Jumlah Energy harus ${min.toLocaleString('id-ID')} sampai ${max.toLocaleString('id-ID')}.`);
  if (n % step) throw new Error(`Jumlah Energy harus kelipatan ${step}.`);
  return { pack: 'custom', credits: n, price: n * CREDIT_PRICING.pricePerCredit };
}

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
    if (rule) {
      total += (Number(rule.credits) || 0) * qty;
      continue;
    }
    const m = title.match(/(\d[\d.]*)\s*(kredit|energy|energi)\b/i);
    if (m) {
      total += Number(m[1].replace(/\./g, '')) * qty;
      continue;
    }
    if (ARA_CREDIT_TITLE.test(title)) total += creditsForAmount((Number(item?.price) || 0) * qty);
  }
  return total;
}

const ARA_CREDIT_TITLE = /\b(credits?|kredit|energy|energi)\b.*\bara\b|\bara\b.*\b(credits?|kredit|energy|energi)\b/i;

export function creditsForAmount(amount) {
  const rupiah = Math.floor(Number(amount) || 0);
  const pack = CREDIT_PRICING.packs.find((p) => p.price === rupiah);
  if (pack) return pack.credits;
  return Math.max(0, Math.floor(rupiah / CREDIT_PRICING.pricePerCredit));
}

export function creditItemsAmount(items, env) {
  return (Array.isArray(items) ? items : []).reduce((sum, item) => {
    if (creditsForOrder([item], env) <= 0) return sum;
    const qty = Math.max(1, Number(item?.qty) || 1);
    return sum + Math.max(0, Math.floor((Number(item?.price) || 0) * qty));
  }, 0);
}

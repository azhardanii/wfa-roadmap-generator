// Credit rules. Ara is free forever; only AI actions spend credits.
// The server is the only place these are enforced. Change the numbers here.

export const CREDITS = {
  // Given once per email for the whole WFA ecosystem (Sekolah WFA, ARA, KANA):
  // someone who already joined from another app does not get it again.
  welcome: 15,
  // The monthly free top-up was removed (Dec 2026). Kept at 0 so clients reading it show none.
  monthlyFree: 0,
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
  refine_step: 1,
  habit_from_task: 2,
  habits_from_goal: 2,
  habit_insight: 1
};

// Actions billed per item in the AI reply: the first item is paid up front, each extra item
// is charged after the reply arrives. If Energy runs out, the reply is cut to what was paid.
export const PER_ITEM_ACTIONS = {
  habits_from_goal: { key: 'habits', max: 4 }
};

export function readItems(text, key) {
  try {
    const clean = String(text || '').replace(/```json|```/g, '').trim();
    const match = clean.match(/\{[\s\S]*\}/);
    const obj = JSON.parse(match ? match[0] : clean);
    return Array.isArray(obj?.[key]) ? { obj, list: obj[key] } : null;
  } catch {
    return null;
  }
}

/** Charges the extra items of a per-item action. chargeOne(i) returns { ok, cost, balance }. */
export async function chargeExtraItems(action, text, chargeOne) {
  const rule = PER_ITEM_ACTIONS[action];
  const parsed = rule ? readItems(text, rule.key) : null;
  if (!parsed) return { text, extraCost: 0, balance: null, trimmed: 0 };
  const list = parsed.list.slice(0, rule.max);
  let paid = Math.min(1, list.length);
  let extraCost = 0;
  let balance = null;
  for (let i = 1; i < list.length; i += 1) {
    let r = null;
    try {
      r = await chargeOne(i);
    } catch {
      r = null;
    }
    if (!r?.ok) break;
    paid += 1;
    extraCost += Number(r.cost) || 0;
    if (r.balance != null) balance = r.balance;
  }
  const trimmed = parsed.list.length - paid;
  const out = trimmed > 0 || parsed.list.length !== list.length ? JSON.stringify({ ...parsed.obj, [rule.key]: list.slice(0, paid), trimmed: list.length - paid }) : text;
  return { text: out, extraCost, balance, trimmed: list.length - paid };
}

export const CREDIT_PRICING = {
  pricePerCredit: 250,
  packs: [
    { id: 'p100', credits: 100, price: 25000 },
    { id: 'p500', credits: 500, price: 99900 },
    { id: 'p1000', credits: 1000, price: 178900 }
  ],
  custom: { min: 10, max: 20000, step: 1 }
};

export const PRICING_LIMITS = { minPayment: 1000, maxPayment: 50000000, maxPacks: 6 };

const toInt = (v) => Math.floor(Number(v));

export function normalizePricing(raw) {
  const price = toInt(raw?.pricePerCredit);
  if (!Number.isFinite(price) || price < 1 || price > 1000000) throw new Error('Harga per Energy harus Rp1 sampai Rp1.000.000.');
  const list = Array.isArray(raw?.packs) ? raw.packs : [];
  if (list.length > PRICING_LIMITS.maxPacks) throw new Error(`Paling banyak ${PRICING_LIMITS.maxPacks} paket.`);
  const seen = new Set();
  const packs = list
    .map((p) => ({ credits: toInt(p?.credits), price: toInt(p?.price) }))
    .map((p) => {
      if (!Number.isFinite(p.credits) || p.credits < 1 || p.credits > 1000000) throw new Error('Jumlah Energy paket harus 1 sampai 1.000.000.');
      if (!Number.isFinite(p.price) || p.price < PRICING_LIMITS.minPayment || p.price > PRICING_LIMITS.maxPayment) throw new Error(`Harga paket harus Rp${PRICING_LIMITS.minPayment.toLocaleString('id-ID')} sampai Rp${PRICING_LIMITS.maxPayment.toLocaleString('id-ID')}.`);
      if (seen.has(p.credits)) throw new Error(`Paket ${p.credits.toLocaleString('id-ID')} Energy ada dua.`);
      seen.add(p.credits);
      return { id: `p${p.credits}`, ...p };
    })
    .sort((a, b) => a.credits - b.credits);
  const min = toInt(raw?.custom?.min ?? CREDIT_PRICING.custom.min);
  if (!Number.isFinite(min) || min < 1) throw new Error('Minimal isi sendiri harus 1 Energy atau lebih.');
  if (min * price < PRICING_LIMITS.minPayment) throw new Error(`Minimal isi sendiri x harga per Energy harus paling sedikit Rp${PRICING_LIMITS.minPayment.toLocaleString('id-ID')}.`);
  const max = Math.min(toInt(raw?.custom?.max ?? CREDIT_PRICING.custom.max) || CREDIT_PRICING.custom.max, Math.floor(PRICING_LIMITS.maxPayment / price));
  if (max < min) throw new Error('Batas atas isi sendiri lebih kecil dari minimalnya.');
  return { pricePerCredit: price, packs, custom: { min, max, step: 1 } };
}

export function quoteCredits({ packId, credits }, pricing = CREDIT_PRICING) {
  if (packId && packId !== 'custom') {
    const pack = pricing.packs.find((p) => p.id === packId);
    if (!pack) throw new Error('Paket Energy tidak dikenal. Muat ulang lalu pilih lagi.');
    return { pack: pack.id, credits: pack.credits, price: pack.price };
  }
  const n = Math.floor(Number(credits));
  const { min, max, step = 1 } = pricing.custom;
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Jumlah Energy harus ${min.toLocaleString('id-ID')} sampai ${max.toLocaleString('id-ID')}.`);
  if (step > 1 && n % step) throw new Error(`Jumlah Energy harus kelipatan ${step}.`);
  return { pack: 'custom', credits: n, price: n * pricing.pricePerCredit };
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
export function creditsForOrder(items, env, pricing = CREDIT_PRICING) {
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
    if (ARA_CREDIT_TITLE.test(title)) total += creditsForAmount((Number(item?.price) || 0) * qty, pricing);
  }
  return total;
}

const ARA_CREDIT_TITLE = /\b(credits?|kredit|energy|energi)\b.*\bara\b|\bara\b.*\b(credits?|kredit|energy|energi)\b/i;

export function creditsForAmount(amount, pricing = CREDIT_PRICING) {
  const rupiah = Math.floor(Number(amount) || 0);
  const pack = pricing.packs.find((p) => p.price === rupiah);
  if (pack) return pack.credits;
  return Math.max(0, Math.floor(rupiah / pricing.pricePerCredit));
}

export function creditItemsAmount(items, env, pricing = CREDIT_PRICING) {
  return (Array.isArray(items) ? items : []).reduce((sum, item) => {
    if (creditsForOrder([item], env, pricing) <= 0) return sum;
    const qty = Math.max(1, Number(item?.qty) || 1);
    return sum + Math.max(0, Math.floor((Number(item?.price) || 0) * qty));
  }, 0);
}

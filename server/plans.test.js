import { describe, it, expect } from 'vitest';
import { CREDIT_PRICING, normalizePricing, quoteCredits, creditsForAmount } from './plans.js';

describe('Energy pricing', () => {
  it('uses the default prices', () => {
    expect(CREDIT_PRICING.pricePerCredit).toBe(250);
    expect(CREDIT_PRICING.packs.map((p) => [p.credits, p.price])).toEqual([
      [100, 25000],
      [500, 99900],
      [1000, 178900]
    ]);
  });

  it('accepts any custom amount from the minimum, no multiples', () => {
    expect(quoteCredits({ credits: 14 })).toEqual({ pack: 'custom', credits: 14, price: 3500 });
    expect(quoteCredits({ credits: 39 }).price).toBe(9750);
    expect(() => quoteCredits({ credits: 9 })).toThrow('10');
  });

  it('normalizes admin pricing and derives pack ids', () => {
    const p = normalizePricing({ pricePerCredit: '300', custom: { min: 5 }, packs: [{ credits: 500, price: 120000 }, { credits: 50, price: 15000 }] });
    expect(p.pricePerCredit).toBe(300);
    expect(p.packs.map((x) => x.id)).toEqual(['p50', 'p500']);
    expect(p.custom).toMatchObject({ min: 5, step: 1 });
    expect(quoteCredits({ packId: 'p500' }, p).price).toBe(120000);
    expect(creditsForAmount(120000, p)).toBe(500);
    expect(creditsForAmount(3000, p)).toBe(10);
  });

  it('rejects broken pricing', () => {
    expect(() => normalizePricing({ pricePerCredit: 0, packs: [] })).toThrow();
    expect(() => normalizePricing({ pricePerCredit: 250, packs: [{ credits: 100, price: 10 }] })).toThrow('Harga paket');
    expect(() => normalizePricing({ pricePerCredit: 250, packs: [{ credits: 100, price: 25000 }, { credits: 100, price: 20000 }] })).toThrow('ada dua');
    expect(() => normalizePricing({ pricePerCredit: 50, custom: { min: 10 }, packs: [] })).toThrow('Minimal isi sendiri');
  });
});

describe('per-habit billing', () => {
  const reply = JSON.stringify({ habits: [{ title: 'A' }, { title: 'B' }, { title: 'C' }] });

  it('charges each extra habit after the first', async () => {
    const { ACTION_COSTS, chargeExtraItems } = await import('./plans.js');
    expect(ACTION_COSTS.habit_from_task).toBe(2);
    expect(ACTION_COSTS.habits_from_goal).toBe(2);
    const calls = [];
    const out = await chargeExtraItems('habits_from_goal', reply, async (i) => {
      calls.push(i);
      return { ok: true, cost: 2, balance: 10 - i * 2 };
    });
    expect(calls).toEqual([1, 2]);
    expect(out).toMatchObject({ extraCost: 4, balance: 6, trimmed: 0, text: reply });
  });

  it('cuts the reply to the habits that were paid for', async () => {
    const { chargeExtraItems } = await import('./plans.js');
    const out = await chargeExtraItems('habits_from_goal', reply, async (i) => (i === 1 ? { ok: true, cost: 2, balance: 0 } : { ok: false }));
    expect(out.extraCost).toBe(2);
    expect(out.trimmed).toBe(1);
    expect(JSON.parse(out.text).habits.map((h) => h.title)).toEqual(['A', 'B']);
    const thrown = await chargeExtraItems('habits_from_goal', reply, async () => {
      throw new Error('down');
    });
    expect(JSON.parse(thrown.text).habits).toHaveLength(1);
  });

  it('leaves other actions untouched', async () => {
    const { chargeExtraItems } = await import('./plans.js');
    const out = await chargeExtraItems('roadmap', reply, async () => ({ ok: true }));
    expect(out).toMatchObject({ text: reply, extraCost: 0, trimmed: 0 });
  });
});

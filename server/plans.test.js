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

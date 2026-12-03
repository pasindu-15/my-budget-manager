import { describe, expect, it } from 'vitest';
import { ruleKey, suggestCategory } from '../../src/bill/categorise';

const LINES = ['Utilities', 'Fish/Meat/Eggs', 'Groceries', 'Vegetables', 'Fruits', 'Dairy Products', 'Transport', 'Other']
  .map((name) => ({ categoryId: `c-${name}`, name }));
const cat = (description: string, code?: string, rules = new Map<string, string>()) =>
  suggestCategory({ description, code }, LINES, rules);

describe('suggestCategory', () => {
  it.each([
    ['CHICKEN FULL BREAST SKINLESS', 'Fish/Meat/Eggs'],
    ['MUTTON CURRY CUT', 'Fish/Meat/Eggs'],
    ['HIGHLAND FULL CREAM UHT MILK PKT 900ML', 'Dairy Products'],
    ['MALIBAN CREAM CRACKER BUDDY 230G', 'Groceries'],
    ['KEELLS MULTIGRAIN BREAD 200G', 'Groceries'],
    ['COCONUT', 'Groceries'],
    ['MANGO - KARTHAKOLOMBAN', 'Fruits'],
    ['DELUM (LOCAL)', 'Fruits'],
    ['PRE-PACKED RED ONIONS', 'Vegetables'],
    ['GREEN PLUS AGRI SUN DRIED MUSHROOM', 'Vegetables'],
    ['BITTER GOURD', 'Vegetables'],
    ['Large Polythene Bag', 'Other'],
  ])('%s → %s', (description, expected) => {
    expect(cat(description)).toBe(`c-${expected}`);
  });

  it('leaves an unknown item for the owner to pick', () => {
    expect(cat('MYSTERY THING 1KG')).toBeNull();
  });
  it('returns null when the matching category is not in this month', () => {
    expect(suggestCategory({ description: 'CHICKEN' }, LINES.filter((l) => l.name !== 'Fish/Meat/Eggs'), new Map())).toBeNull();
  });
  it('prefers a learned rule, by code first and then by name', () => {
    expect(cat('COCONUT', '912005', new Map([['code:912005', 'c-Vegetables']]))).toBe('c-Vegetables');
    expect(cat('COCONUT', undefined, new Map([['name:coconut', 'c-Fruits']]))).toBe('c-Fruits');
  });
  it('ignores a learned rule whose category is not in this month', () => {
    expect(cat('COCONUT', '912005', new Map([['code:912005', 'c-Gone']]))).toBe('c-Groceries');
  });
});

describe('ruleKey', () => {
  it('uses the product code when there is one, else the tidied name', () => {
    expect(ruleKey({ code: '912005', description: 'COCONUT' })).toBe('code:912005');
    expect(ruleKey({ description: '  Pre-Packed  RED onions ' })).toBe('name:pre packed red onions');
  });
});

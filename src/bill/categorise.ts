/** Built-in item keywords (spec §9.1). Earlier groups win; learned rules beat all of them. */
const GROUPS: [category: string, keywords: string[]][] = [
  ['Fish/Meat/Eggs', ['chicken', 'mutton', 'beef', 'pork', 'lamb', 'fish', 'tuna', 'salmon', 'prawn', 'prawns', 'cuttlefish', 'squid', 'crab', 'egg', 'eggs', 'sausage', 'sausages', 'meatballs']],
  ['Dairy Products', ['milk', 'yoghurt', 'yogurt', 'curd', 'cheese', 'butter', 'cream', 'ghee']],
  ['Fruits', ['mango', 'banana', 'papaya', 'pineapple', 'apple', 'orange', 'grapes', 'delum', 'pomegranate', 'avocado', 'watermelon', 'guava', 'lime', 'lemon', 'passion', 'rambutan', 'mangosteen', 'durian']],
  ['Vegetables', ['leeks', 'tomato', 'tomatoes', 'pumpkin', 'beans', 'onion', 'onions', 'cucumber', 'gourd', 'kekiri', 'potato', 'potatoes', 'carrot', 'cabbage', 'brinjal', 'okra', 'bandakka', 'capsicum', 'chilli', 'garlic', 'ginger', 'mushroom', 'beetroot', 'radish', 'spinach', 'gotukola', 'kankun', 'drumstick', 'ash plantain']],
  ['Groceries', ['rice', 'bread', 'flour', 'sugar', 'salt', 'dhal', 'dal', 'cracker', 'crackers', 'biscuit', 'biscuits', 'noodles', 'pasta', 'oil', 'tea', 'coffee', 'coconut', 'spices', 'curry powder', 'soya', 'sauce', 'jam', 'cereal', 'oats']],
  ['Other', ['polythene', 'bag', 'bags']],
];

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export interface ItemRef { description: string; code?: string }
export interface CategoryLine { categoryId: string; name: string }

/** The key a learned rule is stored under: the product code when read, else the tidied name. */
export function ruleKey(item: ItemRef): string {
  return item.code && /^\d{5,6}$/.test(item.code) ? `code:${item.code}` : `name:${words(item.description)}`;
}

/** A category from this month for the item, or null when the owner has to pick one. */
export function suggestCategory(item: ItemRef, lines: CategoryLine[], rules: Map<string, string>): string | null {
  const inMonth = new Set(lines.map((l) => l.categoryId));
  for (const key of [item.code && /^\d{5,6}$/.test(item.code) ? `code:${item.code}` : '', `name:${words(item.description)}`]) {
    const learned = key && rules.get(key);
    if (learned && inMonth.has(learned)) return learned;
  }
  const text = ` ${words(item.description)} `;
  const byName = new Map(lines.map((l) => [l.name.trim().toLowerCase(), l.categoryId]));
  for (const [category, keywords] of GROUPS) {
    const hit = keywords.some((k) => text.includes(` ${k} `) && !(k === 'cream' && /\bcrackers?\b/.test(text)));
    if (hit) return byName.get(category.toLowerCase()) ?? null;
  }
  return null;
}

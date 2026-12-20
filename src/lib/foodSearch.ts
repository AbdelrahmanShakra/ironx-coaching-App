export type FoodSearchResult = {
  id: string;
  name: string;
  brand: string;
  quantity: string;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  image: string | null;
};

type OpenFoodFactsProduct = {
  code?: string;
  product_name?: string;
  brands?: string;
  quantity?: string;
  image_front_small_url?: string;
  nutriments?: Record<string, unknown>;
};

const numeric = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : null;
};

export function normalizeFoodProduct(product: OpenFoodFactsProduct): FoodSearchResult | null {
  const name = String(product.product_name || '').trim();
  if (!name) return null;
  const n = product.nutriments || {};
  const calories = numeric(n['energy-kcal_100g'] ?? n['energy-kcal_value']);
  return {
    id: String(product.code || `${name}-${product.brands || ''}`),
    name,
    brand: String(product.brands || '').trim(),
    quantity: String(product.quantity || '100 g').trim(),
    calories,
    protein: numeric(n['proteins_100g']),
    carbs: numeric(n['carbohydrates_100g']),
    fat: numeric(n['fat_100g']),
    image: typeof product.image_front_small_url === 'string' && /^https:\/\//i.test(product.image_front_small_url)
      ? product.image_front_small_url
      : null,
  };
}

export async function searchOpenFoodFacts(query: string): Promise<FoodSearchResult[]> {
  const term = query.trim();
  if (term.length < 2) return [];
  const params = new URLSearchParams({
    search_terms: term,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '12',
    fields: 'code,product_name,brands,quantity,image_front_small_url,nutriments',
  });
  const response = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Food search unavailable (${response.status}).`);
  const payload = await response.json() as { products?: OpenFoodFactsProduct[] };
  return (Array.isArray(payload.products) ? payload.products : [])
    .map(normalizeFoodProduct)
    .filter((item): item is FoodSearchResult => item !== null);
}

/**
 * An invented kitchen for trying the app: `npm run db:seed:demo`.
 *
 * Every price, supplier and recipe here is made up. Product ids match the reference data, so
 * nutrition, allergens and sizes are real. Everything is marked as a sample, and the
 * "Remove samples" button in the app takes it all out again.
 */

import type {
  OfferApproval,
  Product,
  Recipe,
  RecipeIngredient,
  Supplier,
  TrimYieldChoice,
} from "@/domain/types";
import { UNKNOWN_SIZE } from "@/domain/product-size";
import type { Unit } from "@/domain/units";

const SUPPLIERS = {
  harbor: { id: "demo-harbor", name: "Harbor Foodservice", isTrusted: true },
  greenMarket: { id: "demo-green-market", name: "Green Market Produce", isTrusted: true },
  // Not trusted, so its prices show up as waiting for approval.
  bayside: { id: "demo-bayside", name: "Bayside Seafood", isTrusted: false },
} satisfies Record<string, Supplier>;

interface DemoOffer {
  supplier: keyof typeof SUPPLIERS;
  pack: [quantity: number, unit: Unit];
  price: number;
  previousPrice?: number;
  approval?: OfferApproval;
}

interface DemoProduct {
  id: string;
  name: string;
  category: string;
  stockUnit: Unit;
  searchAliases?: string;
  isMadeInHouse?: boolean;
  offers: DemoOffer[];
}

// prettier-ignore
const DEMO_PRODUCTS: DemoProduct[] = [
  // Dairy
  { id: "usf-butter", name: "Butter, unsalted AA, Glenview Farms", category: "Dairy", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [36, "lb"], price: 142.5, previousPrice: 131.9 }] },
  { id: "u8002010", name: "Burrata", category: "Dairy", stockUnit: "ea",
    offers: [{ supplier: "harbor", pack: [16, "ea"], price: 46.4 }] },
  { id: "u2293124", name: "Fresh mozzarella, 4 oz ovoline", category: "Dairy", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [18, "lb"], price: 88.2 }] },
  { id: "u6330504", name: "Parmesan, quarter wheel", category: "Dairy", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [20, "lb"], price: 189, previousPrice: 194 }] },
  { id: "u998294", name: "Ricotta impastata", category: "Dairy", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [18, "lb"], price: 52.2 }] },
  { id: "u823013", name: "Eggs, large", category: "Dairy", stockUnit: "ea",
    offers: [{ supplier: "harbor", pack: [180, "ea"], price: 48.6, previousPrice: 57 }] },
  // Dry goods
  { id: "u5484332", name: "Flour, 00 pizza", category: "Dry goods", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [55, "lb"], price: 44.55 }] },
  { id: "u8009656", name: "Yeast, instant", category: "Dry goods", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [1, "lb"], price: 6.2 }] },
  { id: "u7058803", name: "Whole plum tomatoes, #10 can", category: "Dry goods", stockUnit: "ea",
    offers: [{ supplier: "harbor", pack: [6, "ea"], price: 39.9 }] },
  { id: "u1467785", name: "Lasagna sheets", category: "Dry goods", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [10, "lb"], price: 24.8 }] },
  { id: "u1971605", name: "Balsamic glaze", category: "Dry goods", stockUnit: "l",
    offers: [{ supplier: "harbor", pack: [2, "l"], price: 19.6 }] },
  { id: "u7330202", name: "Whole grain Dijon mustard", category: "Dry goods", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [9, "lb"], price: 27.9 }] },
  { id: "u3737327", name: "Honey", category: "Dry goods", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [5, "lb"], price: 21.5 }] },
  { id: "u7863301", name: "Chocolate hazelnut spread", category: "Dry goods", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [6.6, "lb"], price: 31.7 }] },
  { id: "u8884553", name: "Pine nuts", category: "Dry goods", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [5, "lb"], price: 98.5, approval: "rejected" }] },
  { id: "u424722", name: "Kosher salt, Diamond Crystal", category: "Spices", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [36, "lb"], price: 58.3 }] },
  { id: "u760785", name: "Black pepper, ground", category: "Spices", stockUnit: "oz",
    offers: [{ supplier: "harbor", pack: [18, "oz"], price: 17.4 }] },
  { id: "u3899309", name: "Extra virgin olive oil, Corto", category: "Oil and vinegar", stockUnit: "l",
    searchAliases: "evoo", offers: [{ supplier: "harbor", pack: [10, "l"], price: 118 }] },
  { id: "u3293289", name: "Lemon juice", category: "Dry goods", stockUnit: "qt",
    offers: [{ supplier: "greenMarket", pack: [4, "qt"], price: 26.4 }] },
  // Produce
  { id: "u3618741", name: "Garlic, peeled", category: "Produce", stockUnit: "lb",
    offers: [{ supplier: "greenMarket", pack: [5, "lb"], price: 18.5 },
             { supplier: "harbor", pack: [5, "lb"], price: 21.3 }] },
  { id: "u8326696", name: "Yellow onions", category: "Produce", stockUnit: "lb",
    offers: [{ supplier: "greenMarket", pack: [50, "lb"], price: 28.75 }] },
  { id: "wcw-arugula", name: "Baby arugula", category: "Produce", stockUnit: "lb", searchAliases: "rocket",
    offers: [{ supplier: "greenMarket", pack: [4, "lb"], price: 19.8 }] },
  { id: "wcw-basil", name: "Basil, fresh", category: "Produce", stockUnit: "lb",
    offers: [{ supplier: "greenMarket", pack: [1, "lb"], price: 12.9 }] },
  { id: "u2376259", name: "Grape tomatoes", category: "Produce", stockUnit: "lb",
    offers: [{ supplier: "greenMarket", pack: [10, "lb"], price: 23.6 }] },
  { id: "wcw-sprouts", name: "Brussels sprouts, halved and cleaned", category: "Produce", stockUnit: "lb",
    offers: [{ supplier: "greenMarket", pack: [10, "lb"], price: 34.9 }] },
  { id: "u1205582", name: "Strawberries", category: "Produce", stockUnit: "lb",
    offers: [{ supplier: "greenMarket", pack: [8, "lb"], price: 26.5 }] },
  { id: "u278277", name: "Lemons, 200 count", category: "Produce", stockUnit: "ea",
    offers: [{ supplier: "greenMarket", pack: [200, "ea"], price: 54 }] },
  // Meat and seafood
  { id: "u5736602", name: "Ground beef 81/19", category: "Meat", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [20, "lb"], price: 98.6, previousPrice: 94.8 }] },
  { id: "n502929", name: "Pancetta", category: "Meat", stockUnit: "lb",
    offers: [{ supplier: "harbor", pack: [8, "lb"], price: 71.2 }] },
  { id: "inl-swordfish", name: "Swordfish loin, skin off", category: "Seafood", stockUnit: "lb",
    offers: [{ supplier: "bayside", pack: [10, "lb"], price: 168 }] },
  // Made here
  { id: "demo-focaccia", name: "Focaccia, half sheet", category: "Bakery", stockUnit: "ea",
    isMadeInHouse: true, offers: [{ supplier: "harbor", pack: [1, "ea"], price: 6.75 }] },
];

/** Demo products without their sizes, which the seed script adds from the reference data. */
export const demoProducts: Product[] = DEMO_PRODUCTS.map((product) => ({
  ...UNKNOWN_SIZE,
  id: product.id,
  name: product.name,
  category: product.category,
  stockUnit: product.stockUnit,
  searchAliases: product.searchAliases ?? null,
  quantityOnHand: 0,
  isMadeInHouse: product.isMadeInHouse ?? false,
  isSample: true,
  offers: product.offers.map((offer, index) => ({
    id: `${product.id}-offer-${index + 1}`,
    supplier: SUPPLIERS[offer.supplier],
    sku: null,
    packQuantity: offer.pack[0],
    packUnit: offer.pack[1],
    price: offer.price,
    previousPrice: offer.previousPrice ?? null,
    acknowledgedPrice: null,
    approval: offer.approval ?? "default",
    priceUpdatedAt: "2026-12-01T15:00:00.000Z",
  })),
}));

// ---------------------------------------------------------------------------
// Recipes
// ---------------------------------------------------------------------------

function product(
  quantity: number,
  unit: Unit,
  productId: string,
  trimYield: TrimYieldChoice | null = null,
): RecipeIngredient {
  return { item: { type: "product", productId }, quantity, unit, trimYield };
}

function subRecipe(quantity: number, unit: Unit, recipeId: string): RecipeIngredient {
  return { item: { type: "subRecipe", recipeId }, quantity, unit, trimYield: null };
}

function unpriced(quantity: number, unit: Unit, name: string): RecipeIngredient {
  return { item: { type: "unpriced", name }, quantity, unit, trimYield: null };
}

type DemoRecipe = Pick<Recipe, "id" | "name" | "category" | "steps" | "ingredients">;

function plate(
  recipe: DemoRecipe & { menuPrice: number | null; targetFoodCostPercent?: number },
): Recipe {
  return {
    kind: "plate",
    batchQuantity: 1,
    batchUnit: "ea",
    portions: 1,
    targetFoodCostPercent: null,
    isOnMenu: true,
    isSample: true,
    ...recipe,
  };
}

function batch(recipe: DemoRecipe & { makes: [quantity: number, unit: Unit] }): Recipe {
  const { makes, ...details } = recipe;
  return {
    kind: "sub",
    batchQuantity: makes[0],
    batchUnit: makes[1],
    portions: 1,
    menuPrice: null,
    targetFoodCostPercent: null,
    isOnMenu: true,
    isSample: true,
    ...details,
  };
}

export const demoRecipes: Recipe[] = [
  batch({
    id: "demo-marinara",
    name: "House marinara",
    category: "Sauces",
    makes: [6, "qt"],
    ingredients: [
      product(2, "ea", "u7058803"),
      product(8, "oz", "u8326696", { type: "custom", percent: 88 }),
      product(2, "oz", "u3618741"),
      product(0.5, "cup", "u3899309"),
      product(1, "oz", "wcw-basil"),
      product(2, "tbsp", "u424722"),
    ],
    steps: [
      "Sweat the onion in olive oil until soft, then add the garlic for one minute.",
      "Crush the tomatoes in by hand and simmer 40 minutes, stirring often.",
      "Tear in the basil, season with salt and cool in an ice bath.",
    ],
  }),
  batch({
    id: "demo-pizza-dough",
    name: "Pizza dough",
    category: "Breads",
    makes: [16, "lb"],
    ingredients: [
      product(10, "lb", "u5484332"),
      unpriced(3, "qt", "Cold water"),
      product(0.5, "oz", "u8009656"),
      product(4, "oz", "u424722"),
      product(0.5, "cup", "u3899309"),
    ],
    steps: [
      "Mix flour, yeast and water until shaggy, then rest 20 minutes.",
      "Add salt and oil and knead until smooth.",
      "Portion into 9 oz balls and chill overnight.",
    ],
  }),
  batch({
    id: "demo-lemon-vinaigrette",
    name: "Lemon vinaigrette",
    category: "Vinaigrettes",
    makes: [1, "qt"],
    ingredients: [
      product(1, "cup", "u3293289"),
      product(2.5, "cup", "u3899309"),
      product(2, "oz", "u7330202"),
      product(1.5, "oz", "u3737327"),
      product(1, "tbsp", "u424722"),
    ],
    steps: ["Whisk everything but the oil.", "Stream in the oil until it holds together."],
  }),
  plate({
    id: "demo-margherita",
    name: "Margherita pizza",
    category: "Pizza",
    menuPrice: 17,
    ingredients: [
      subRecipe(9, "oz", "demo-pizza-dough"),
      subRecipe(4, "floz", "demo-marinara"),
      product(4, "oz", "u2293124"),
      product(0.5, "oz", "u6330504"),
      product(5, "g", "wcw-basil"),
      product(1, "tbsp", "u3899309"),
    ],
    steps: [
      "Stretch the dough to 12 inches and spread the marinara.",
      "Tear on the mozzarella and bake until the crust blisters.",
      "Finish with parmesan, basil and olive oil.",
    ],
  }),
  plate({
    id: "demo-lasagna",
    name: "Beef and ricotta lasagna",
    category: "Pasta",
    menuPrice: 24,
    targetFoodCostPercent: 25,
    ingredients: [
      product(3, "oz", "u1467785"),
      product(5, "oz", "u5736602"),
      product(4, "oz", "u998294"),
      subRecipe(6, "floz", "demo-marinara"),
      product(1, "oz", "u6330504"),
      product(1, "ea", "u823013"),
    ],
    steps: [
      "Layer pasta, beef, ricotta and marinara.",
      "Bake covered until set, then uncover and brown the top.",
    ],
  }),
  plate({
    id: "demo-swordfish",
    name: "Grilled swordfish",
    category: "Mains",
    menuPrice: 34,
    ingredients: [
      product(7, "oz", "inl-swordfish"),
      product(1.5, "oz", "wcw-arugula"),
      product(2, "oz", "u2376259"),
      subRecipe(1.5, "floz", "demo-lemon-vinaigrette"),
    ],
    steps: [
      "Grill the fish to 130°F and rest it.",
      "Dress the arugula and tomatoes and set on top.",
    ],
  }),
  plate({
    id: "demo-burrata",
    name: "Burrata and tomatoes",
    category: "Apps",
    menuPrice: 16,
    ingredients: [
      product(1, "ea", "u8002010"),
      product(4, "oz", "u2376259"),
      product(3, "g", "wcw-basil"),
      product(0.5, "floz", "u1971605"),
      product(1, "tbsp", "u8884553"),
    ],
    steps: [
      "Halve the tomatoes and season.",
      "Nest the burrata, then glaze and scatter pine nuts.",
    ],
  }),
  plate({
    id: "demo-sprouts",
    name: "Crispy Brussels sprouts",
    category: "Sides",
    menuPrice: 11,
    ingredients: [
      product(6, "oz", "wcw-sprouts"),
      product(1, "oz", "n502929"),
      product(0.5, "oz", "u3737327"),
      product(0.25, "ea", "u278277"),
    ],
    steps: ["Fry until the edges are dark.", "Toss with pancetta, honey and a squeeze of lemon."],
  }),
  plate({
    id: "demo-dessert-pizza",
    name: "Strawberry hazelnut pizza",
    category: "Desserts",
    menuPrice: null,
    ingredients: [
      subRecipe(6, "oz", "demo-pizza-dough"),
      product(2, "oz", "u7863301"),
      product(3, "oz", "u1205582"),
    ],
    steps: ["Bake the dough plain.", "Spread while warm and top with strawberries."],
  }),
];

export const demoTargetFoodCostPercent = 28;

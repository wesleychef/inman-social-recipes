"use client";

/**
 * The kitchen as the recipe form sees it. A product or sub recipe made halfway through a
 * recipe is added here right away, so it can be used before the page has reloaded.
 */

import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

import type { Kitchen, Product, Recipe } from "@/domain/types";

interface KitchenCatalog {
  kitchen: Kitchen;
  addProduct: (product: Product) => void;
  addRecipe: (recipe: Recipe) => void;
}

const KitchenCatalogContext = createContext<KitchenCatalog | null>(null);

export function KitchenCatalogProvider({
  kitchen,
  children,
}: {
  kitchen: Kitchen;
  children: ReactNode;
}) {
  const [addedProducts, setAddedProducts] = useState<Record<string, Product>>({});
  const [addedRecipes, setAddedRecipes] = useState<Record<string, Recipe>>({});

  const catalog = useMemo<KitchenCatalog>(
    () => ({
      kitchen: {
        ...kitchen,
        products: { ...kitchen.products, ...addedProducts },
        recipes: { ...kitchen.recipes, ...addedRecipes },
      },
      addProduct: (product) =>
        setAddedProducts((current) => ({ ...current, [product.id]: product })),
      addRecipe: (recipe) => setAddedRecipes((current) => ({ ...current, [recipe.id]: recipe })),
    }),
    [kitchen, addedProducts, addedRecipes],
  );

  return <KitchenCatalogContext value={catalog}>{children}</KitchenCatalogContext>;
}

export function useKitchenCatalog(): KitchenCatalog {
  const catalog = useContext(KitchenCatalogContext);
  if (!catalog) throw new Error("useKitchenCatalog needs to be inside a KitchenCatalogProvider");
  return catalog;
}

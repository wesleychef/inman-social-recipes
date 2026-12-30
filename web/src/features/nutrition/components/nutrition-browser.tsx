"use client";

import Link from "next/link";
import { Fragment, useState } from "react";

import { ListCard, Note } from "@/components/shared/lists";
import { SectionHeading } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { SegmentedLinks } from "@/components/shared/segmented-links";
import { groupByCategory } from "@/domain/products";
import { RECIPE_SECTIONS } from "@/domain/recipes";
import { normalizeText } from "@/domain/text";
import type { RecipeKind } from "@/domain/types";

import type { NutritionListItem } from "../nutrition-list-item";
import { AllergenSummaryText } from "./allergen-summary";

interface NutritionBrowserProps {
  recipes: NutritionListItem[];
  kind: RecipeKind;
}

/** Every recipe with its calories, macros and allergens. */
export function NutritionBrowser({ recipes, kind }: NutritionBrowserProps) {
  const [search, setSearch] = useState("");
  const searchTerm = normalizeText(search);
  // A search looks through plates and sub recipes alike.
  const visible = recipes.filter((recipe) =>
    searchTerm ? recipe.searchText.includes(searchTerm) : recipe.kind === kind,
  );
  const sectionOrder = searchTerm
    ? [...RECIPE_SECTIONS.plate, ...RECIPE_SECTIONS.sub]
    : RECIPE_SECTIONS[kind];

  return (
    <>
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search recipes and ingredients"
      />
      <SegmentedLinks
        label="Recipe type"
        links={[
          { href: "/nutrition", label: "Inman recipes", isActive: kind === "plate" },
          { href: "/nutrition?kind=sub", label: "Sub recipes", isActive: kind === "sub" },
        ]}
      />
      {visible.length === 0 && (
        <Note>
          {searchTerm
            ? "Nothing matches that search."
            : "No recipes here yet. Add one and its nutrition shows up on its own."}
        </Note>
      )}
      {groupByCategory(visible, [...new Set(sectionOrder)]).map(({ category, items }) => (
        <Fragment key={category}>
          <SectionHeading>{category}</SectionHeading>
          <ListCard>
            {items.map((recipe) => (
              <NutritionRow key={recipe.id} recipe={recipe} />
            ))}
          </ListCard>
        </Fragment>
      ))}
    </>
  );
}

function NutritionRow({ recipe }: { recipe: NutritionListItem }) {
  return (
    <Link
      href={`/nutrition/${recipe.id}`}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 px-3.5 py-2 hover:bg-muted"
    >
      <strong className="font-semibold">{recipe.name}</strong>
      <strong className="text-right font-semibold tabular-nums">{recipe.calories}</strong>
      <span className="text-xs text-muted-foreground">{recipe.macros}</span>
      <span className="text-right text-xs text-muted-foreground">{recipe.serving}</span>
      <AllergenSummaryText summary={recipe.allergens} className="col-span-full" />
    </Link>
  );
}

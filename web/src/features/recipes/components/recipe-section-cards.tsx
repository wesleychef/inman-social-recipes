import Link from "next/link";

import { Note } from "@/components/shared/lists";
import { groupByCategory } from "@/domain/products";
import { CORE_PLATE_SECTIONS, RECIPE_SECTIONS } from "@/domain/recipes";
import { joinNames } from "@/domain/text";
import type { RecipeKind } from "@/domain/types";

import { ALL_SECTIONS, recipeListHref } from "../links";
import type { RecipeListItem } from "../recipe-list-item";

const NAMES_PREVIEWED = 3;

/** One card per menu or prep section, with a peek at what is inside. */
export function RecipeSectionCards({
  recipes,
  kind,
}: {
  recipes: RecipeListItem[];
  kind: RecipeKind;
}) {
  if (kind === "sub" && recipes.length === 0) {
    return <Note>No sub recipes yet. Tap + Recipe to add one.</Note>;
  }

  const filledSections = groupByCategory(recipes, RECIPE_SECTIONS[kind]);
  // The main menu sections show even when empty, so there is always somewhere to start.
  const emptySections = (kind === "plate" ? CORE_PLATE_SECTIONS : [])
    .filter((section) => !filledSections.some(({ category }) => category === section))
    .map((category) => ({ category, items: [] }));

  const sections = [...filledSections, ...emptySections].sort(
    (a, b) => sectionOrder(kind, a.category) - sectionOrder(kind, b.category),
  );

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
      {kind === "sub" && (
        <SectionCard
          href={recipeListHref(kind, ALL_SECTIONS)}
          title="All sub recipes"
          recipes={recipes}
        />
      )}
      {sections.map(({ category, items }) => (
        <SectionCard
          key={category}
          href={recipeListHref(kind, category)}
          title={category}
          recipes={items}
        />
      ))}
    </div>
  );
}

/** Sections the app doesn't know go last. */
function sectionOrder(kind: RecipeKind, section: string): number {
  const index = RECIPE_SECTIONS[kind].indexOf(section);
  return index === -1 ? RECIPE_SECTIONS[kind].length : index;
}

function SectionCard({
  href,
  title,
  recipes,
}: {
  href: string;
  title: string;
  recipes: RecipeListItem[];
}) {
  const preview = joinNames(recipes.slice(0, NAMES_PREVIEWED).map((recipe) => recipe.name));
  return (
    <Link href={href} className="flex flex-col gap-1 rounded-2xl bg-card px-4 py-3">
      <span className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <span className="text-xs text-muted-foreground tabular-nums">{recipes.length}</span>
      </span>
      <span className="line-clamp-2 text-xs text-muted-foreground">
        {preview || "No recipes yet"}
      </span>
      <span className="text-sm font-semibold text-link">Open ›</span>
    </Link>
  );
}

"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Note } from "@/components/shared/lists";
import { BackLink, SectionHeading } from "@/components/shared/page-header";
import { SearchField } from "@/components/shared/search-field";
import { SegmentedLinks } from "@/components/shared/segmented-links";
import { Button } from "@/components/ui/button";
import { normalizeText } from "@/domain/text";
import type { RecipeKind } from "@/domain/types";

import { ALL_SECTIONS, newRecipeHref, recipeListHref } from "../links";
import type { RecipeListItem } from "../recipe-list-item";
import { RecipeSectionCards } from "./recipe-section-cards";
import { RecipeTable } from "./recipe-table";

interface RecipeBrowserProps {
  recipes: RecipeListItem[];
  kind: RecipeKind;
  /** The section that is open, or null for the section cards. */
  section: string | null;
  canEdit: boolean;
}

/** The recipe screen: section cards, one section's recipes, or search results. */
export function RecipeBrowser({ recipes, kind, section, canEdit }: RecipeBrowserProps) {
  const [search, setSearch] = useState("");
  const searchTerm = normalizeText(search);

  return (
    <>
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search recipes and ingredients"
      />
      <div className="flex items-center gap-2.5">
        <SegmentedLinks
          label="Recipe type"
          className="flex-1"
          links={[
            { href: recipeListHref("plate"), label: "Inman recipes", isActive: kind === "plate" },
            { href: recipeListHref("sub"), label: "Sub recipes", isActive: kind === "sub" },
          ]}
        />
        {canEdit && (
          <Button asChild className="rounded-full">
            <Link href={newRecipeHref(kind, section ?? undefined)}>
              <Plus aria-hidden /> Recipe
            </Link>
          </Button>
        )}
      </div>

      {searchTerm ? (
        <RecipeTable
          recipes={recipes.filter((recipe) => recipe.searchText.includes(searchTerm))}
          emptyMessage="Nothing matches that search."
        />
      ) : (
        <RecipesInView recipes={recipes} kind={kind} section={section} />
      )}
    </>
  );
}

function RecipesInView({
  recipes,
  kind,
  section,
}: Pick<RecipeBrowserProps, "recipes" | "kind" | "section">) {
  const recipesOfKind = recipes.filter((recipe) => recipe.kind === kind);
  if (section === null) return <RecipeSectionCards recipes={recipesOfKind} kind={kind} />;

  const allTitle = kind === "plate" ? "All recipes" : "All sub recipes";
  const isAll = section === ALL_SECTIONS;
  return (
    <>
      <BackLink href={recipeListHref(kind)}>Sections</BackLink>
      <SectionHeading>{isAll ? allTitle : section}</SectionHeading>
      <RecipeTable
        recipes={recipesOfKind.filter((recipe) => isAll || recipe.category === section)}
        emptyMessage="Nothing here yet."
      />
      {recipesOfKind.length === 0 && <Note>Add one with + Recipe.</Note>}
    </>
  );
}

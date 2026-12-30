import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { ListCard, Note } from "@/components/shared/lists";
import { SectionHeading } from "@/components/shared/page-header";
import { groupByCategory } from "@/domain/products";
import { RECIPE_SECTIONS } from "@/domain/recipes";
import { joinNames } from "@/domain/text";
import { cn } from "@/lib/utils";

import type { DishResult, GuestAllergyResults } from "../guest-allergy-search";

interface GuestAllergyResultsListProps {
  dishes: NonNullable<GuestAllergyResults["dishes"]>;
  servedCount: number;
}

/** The menu split into what the guest can eat, what to check first, and what to avoid. */
export function GuestAllergyResultsList({ dishes, servedCount }: GuestAllergyResultsListProps) {
  const { canEat, checkFirst, cannotEat } = dishes;
  return (
    <>
      <h2 className="w-fit rounded-lg bg-success px-2.5 py-1 text-base font-semibold text-white">
        Can eat ({canEat.length})
      </h2>
      {canEat.length > 0 ? (
        <ListCard>
          {groupByCategory(canEat, RECIPE_SECTIONS.plate).map(({ category, items }) => (
            <section key={category} aria-label={category} className="divide-y">
              <h3 className="bg-muted px-3.5 py-1.5 text-xs font-semibold text-muted-foreground">
                {category}
              </h3>
              {items.map((dish) => (
                <DishRow key={dish.recipeId} dish={dish} />
              ))}
            </section>
          ))}
        </ListCard>
      ) : (
        <Note>
          {servedCount > 0
            ? "No dish on the menu is clear for this guest from the recipes alone."
            : "No dishes are on the menu yet."}
        </Note>
      )}

      {checkFirst.length > 0 && (
        <DishSection title={`Check first (${checkFirst.length})`} dishes={checkFirst} isUncertain />
      )}
      {cannotEat.length > 0 && (
        <DishSection title={`Can’t eat (${cannotEat.length})`} dishes={cannotEat} />
      )}

      <Note className="text-xs">
        This goes by your recipes only. Always tell the kitchen about the allergy. Shared fryers,
        pans, boards and garnishes can still cause a reaction.
      </Note>
    </>
  );
}

function DishSection({
  title,
  dishes,
  isUncertain = false,
}: {
  title: string;
  dishes: DishResult[];
  isUncertain?: boolean;
}) {
  return (
    <>
      <SectionHeading>{title}</SectionHeading>
      <ListCard>
        {dishes.map((dish) => (
          <DishRow key={dish.recipeId} dish={dish} isUncertain={isUncertain} />
        ))}
      </ListCard>
    </>
  );
}

function DishRow({ dish, isUncertain = false }: { dish: DishResult; isUncertain?: boolean }) {
  return (
    <Link href={`/nutrition/${dish.recipeId}`} className="block px-3.5 py-2 hover:bg-muted">
      <span className="flex items-center justify-between gap-3">
        <strong className="font-semibold">{dish.name}</strong>
        {dish.reasons.length > 0 ? (
          <span className="text-xs text-muted-foreground">{dish.category}</span>
        ) : (
          <ChevronRight className="size-4 text-link" aria-hidden />
        )}
      </span>
      {dish.reasons.map(({ reason, ingredients }) => (
        <span key={reason} className={cn("block text-xs", isUncertain && "text-destructive")}>
          <ReasonText reason={reason} ingredients={ingredients} isUncertain={isUncertain} />
        </span>
      ))}
    </Link>
  );
}

function ReasonText({
  reason,
  ingredients,
  isUncertain,
}: DishResult["reasons"][number] & { isUncertain: boolean }) {
  const names = joinNames(ingredients);
  if (isUncertain) return names ? `${reason}: ${names}` : reason;
  return (
    <>
      <strong className="font-semibold">{reason}</strong> in {names}
    </>
  );
}

"use client";

import { Fragment, useId } from "react";

import { ListCard, Note } from "@/components/shared/lists";
import { SectionHeading } from "@/components/shared/page-header";
import { Checkbox } from "@/components/ui/checkbox";
import { groupByCategory } from "@/domain/products";
import { RECIPE_SECTIONS } from "@/domain/recipes";
import type { Recipe } from "@/domain/types";
import { setMenuStatus } from "@/features/recipes/actions";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

type MenuDish = Pick<Recipe, "id" | "name" | "category" | "isOnMenu">;

/** Turns dishes on and off, so the allergy check only covers what is being served. */
export function MenuChecklist({ dishes }: { dishes: MenuDish[] }) {
  if (dishes.length === 0) return <Note>No recipes yet.</Note>;
  return groupByCategory(dishes, RECIPE_SECTIONS.plate).map(({ category, items }) => (
    <Fragment key={category}>
      <SectionHeading>{category}</SectionHeading>
      <ListCard>
        {items.map((dish) => (
          <MenuDishRow key={dish.id} dish={dish} />
        ))}
      </ListCard>
    </Fragment>
  ));
}

function MenuDishRow({ dish }: { dish: MenuDish }) {
  const id = useId();
  const { run, isPending } = useKitchenAction();
  const change = (isOnMenu: boolean) =>
    run(() => setMenuStatus(dish.id, isOnMenu), {
      undo: () => setMenuStatus(dish.id, !isOnMenu),
    });

  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2">
      <label htmlFor={id} className="flex-1 font-semibold">
        {dish.name}
      </label>
      <Checkbox
        id={id}
        checked={dish.isOnMenu}
        disabled={isPending}
        onCheckedChange={(checked) => change(checked === true)}
        className="size-5"
      />
    </div>
  );
}

"use client";

import { type FormEvent, useEffect, useId, useState } from "react";

import {
  FormError,
  LabeledField,
  SelectField,
  TextField,
  toOptions,
} from "@/components/shared/form-fields";
import { UnitSelect } from "@/components/shared/unit-select";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RECIPE_KIND_LABELS, RECIPE_SECTIONS } from "@/domain/recipes";
import { type Recipe, RECIPE_KINDS, type RecipeKind } from "@/domain/types";
import { useKitchenAction } from "@/hooks/use-kitchen-action";

import { saveRecipe } from "../../actions";
import { useKitchenCatalog } from "../../kitchen-catalog";
import {
  createIngredientDraft,
  createRecipeDraft,
  type DraftProblem,
  draftToInput,
  type IngredientDraft,
  type RecipeDraft,
  withBlankRowAtEnd,
} from "../../recipe-draft";
import { IngredientRow } from "./ingredient-row";
import { LiveCostCard } from "./live-cost-card";
import { SubRecipeDialog } from "./sub-recipe-dialog";

const KIND_OPTIONS = RECIPE_KINDS.map((kind) => ({
  value: kind,
  label: RECIPE_KIND_LABELS[kind],
}));

interface RecipeFormProps {
  initialDraft: RecipeDraft;
  /** Null for a new recipe. */
  recipeId: string | null;
  /** A sub recipe made from inside another recipe has to stay a sub recipe. */
  isKindLocked?: boolean;
  /** The ingredient to jump to when the form opens. */
  focusIngredientIndex?: number;
  onDraftChange?: (draft: RecipeDraft) => void;
  onSaved: (recipe: Recipe) => void;
  onCancel: () => void;
}

/** Where a new sub recipe goes once it is saved: an existing row, or a new one. */
interface PendingSubRecipe {
  rowKey: string | null;
  name: string;
}

/**
 * Creates and edits recipes. A sub recipe can be made without leaving: this same form opens
 * again in a dialog, and what it saves is added as an ingredient here.
 */
export function RecipeForm({
  initialDraft,
  recipeId,
  isKindLocked = false,
  focusIngredientIndex,
  onDraftChange,
  onSaved,
  onCancel,
}: RecipeFormProps) {
  const { kitchen, addRecipe } = useKitchenCatalog();
  const { run, isPending } = useKitchenAction();
  const [draft, setDraft] = useState<RecipeDraft>(() => ({
    ...initialDraft,
    ingredients: withBlankRowAtEnd(initialDraft.ingredients),
  }));
  const [problem, setProblem] = useState<DraftProblem | null>(null);
  const [isPickingSubRecipe, setIsPickingSubRecipe] = useState(false);
  const [pendingSubRecipe, setPendingSubRecipe] = useState<PendingSubRecipe | null>(null);
  const isPlate = draft.kind === "plate";

  useEffect(() => onDraftChange?.(draft), [draft, onDraftChange]);

  const update = (changes: Partial<RecipeDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setProblem(null);
  };
  const updateIngredients = (change: (rows: IngredientDraft[]) => IngredientDraft[]) => {
    setDraft((current) => ({
      ...current,
      ingredients: withBlankRowAtEnd(change(current.ingredients)),
    }));
    setProblem(null);
  };
  const updateRow = (key: string, changes: Partial<IngredientDraft>) =>
    updateIngredients((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...changes } : row)),
    );

  const changeKind = (kind: RecipeKind) => {
    const sections = RECIPE_SECTIONS[kind];
    const category = sections.includes(draft.category) ? draft.category : sections[0];
    update({ kind, category });
  };

  /** Puts a sub recipe in the row it was made for, or in a new row before the blank one. */
  const addSubRecipe = (recipe: Recipe, rowKey: string | null) => {
    const linked: Partial<IngredientDraft> = {
      text: recipe.name,
      item: { type: "subRecipe", recipeId: recipe.id },
      unit: recipe.batchUnit,
      trimYield: null,
    };
    if (rowKey) updateRow(rowKey, linked);
    else {
      updateIngredients((rows) => [
        ...rows.filter((row) => row.text.trim() !== ""),
        createIngredientDraft(linked),
      ]);
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    // This form can be nested in another one, which must not be submitted too.
    event.stopPropagation();
    const result = draftToInput(kitchen, draft, recipeId);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    run(() => saveRecipe(result.input, recipeId), {
      onSuccess: ({ recipe }) => onSaved(recipe),
      onError: (message) => setProblem({ message, ingredientKey: null }),
    });
  };

  const stepsId = useId();
  return (
    <form onSubmit={save} className="flex flex-col gap-3.5">
      <TextField
        label="Name"
        value={draft.name}
        autoFocus={!recipeId && draft.name === ""}
        onChange={(name) => update({ name })}
      />
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label="Type"
          value={draft.kind}
          options={KIND_OPTIONS}
          disabled={isKindLocked}
          onChange={changeKind}
        />
        <SelectField
          label="Section"
          value={draft.category}
          options={toOptions([...RECIPE_SECTIONS[draft.kind], draft.category])}
          onChange={(category) => update({ category })}
        />
        {isPlate ? (
          <>
            <TextField
              label="Plates this makes"
              inputMode="decimal"
              value={draft.portions}
              onChange={(portions) => update({ portions })}
            />
            <TextField
              label="Menu price, $"
              inputMode="decimal"
              value={draft.menuPrice}
              onChange={(menuPrice) => update({ menuPrice })}
            />
          </>
        ) : (
          <LabeledField label="Batch yield">
            {(id) => (
              <div className="flex gap-1.5">
                <Input
                  id={id}
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft.batchQuantity}
                  onChange={(event) => update({ batchQuantity: event.target.value })}
                />
                <UnitSelect
                  aria-label="Yield unit"
                  value={draft.batchUnit}
                  onChange={(batchUnit) => update({ batchUnit })}
                />
              </div>
            )}
          </LabeledField>
        )}
      </div>

      <fieldset>
        <legend className="font-semibold">Ingredients</legend>
        <p className="text-xs text-muted-foreground">
          Type it, press enter, then pick the yield. Enter the amount after trimming.
        </p>
        <div className="divide-y">
          {draft.ingredients.map((row, index) => (
            <IngredientRow
              key={row.key}
              row={row}
              recipeId={recipeId}
              isInvalid={problem?.ingredientKey === row.key}
              shouldFocus={index === focusIngredientIndex}
              onChange={(changes) => updateRow(row.key, changes)}
              onRemove={() =>
                updateIngredients((rows) => rows.filter((other) => other.key !== row.key))
              }
              onMakeSubRecipe={(name) => setPendingSubRecipe({ rowKey: row.key, name })}
            />
          ))}
        </div>
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={() => setIsPickingSubRecipe(true)}
        >
          + Add sub recipe
        </Button>
      </fieldset>

      {isPlate && <LiveCostCard draft={draft} onChange={update} />}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={stepsId} className="text-xs text-muted-foreground">
          Method or plating, one step per line
        </label>
        <Textarea
          id={stepsId}
          rows={6}
          value={draft.steps}
          onChange={(event) => update({ steps: event.target.value })}
        />
      </div>

      <FormError message={problem?.message ?? null} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button disabled={isPending}>{isPending ? "Saving…" : "Save"}</Button>
      </div>

      {isPickingSubRecipe && (
        <SubRecipeDialog
          recipeId={recipeId}
          onChoose={(recipe) => {
            addSubRecipe(recipe, null);
            setIsPickingSubRecipe(false);
          }}
          onMakeNew={() => {
            setIsPickingSubRecipe(false);
            setPendingSubRecipe({ rowKey: null, name: "" });
          }}
          onClose={() => setIsPickingSubRecipe(false)}
        />
      )}
      {pendingSubRecipe && (
        <NewSubRecipeDialog
          name={pendingSubRecipe.name}
          parentName={draft.name}
          onSaved={(recipe) => {
            addRecipe(recipe);
            addSubRecipe(recipe, pendingSubRecipe.rowKey);
            setPendingSubRecipe(null);
          }}
          onClose={() => setPendingSubRecipe(null)}
        />
      )}
    </form>
  );
}

function NewSubRecipeDialog({
  name,
  parentName,
  onSaved,
  onClose,
}: {
  name: string;
  parentName: string;
  onSaved: (recipe: Recipe) => void;
  onClose: () => void;
}) {
  const capitalizedName = name.charAt(0).toUpperCase() + name.slice(1);
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className="sm:max-w-2xl"
        // A stray tap outside would throw away everything typed so far.
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>New sub recipe</DialogTitle>
          <DialogDescription>
            For {parentName || "your recipe"}. Save or Cancel takes you back to it.
          </DialogDescription>
        </DialogHeader>
        <RecipeForm
          initialDraft={createRecipeDraft("sub", { name: capitalizedName })}
          recipeId={null}
          isKindLocked
          onSaved={onSaved}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}

"use client";

import { Command as CommandPrimitive } from "cmdk";
import { type KeyboardEvent, useState } from "react";

import { Command, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { parseIngredientText } from "@/domain/ingredient-search";
import type { Kitchen } from "@/domain/types";

import {
  type IngredientChoice,
  type IngredientOption,
  listIngredientOptions,
} from "../../ingredient-options";

interface IngredientComboboxProps {
  kitchen: Kitchen;
  /** The recipe being edited, which can't be its own ingredient. */
  recipeId: string | null;
  text: string;
  isInvalid: boolean;
  autoFocus?: boolean;
  onTextChange: (text: string) => void;
  onChoose: (choice: IngredientChoice) => void;
  /** Called when the person moves on without choosing anything. */
  onLeave: () => void;
}

/**
 * Whether Enter may link a close match. The first one is highlighted without anyone picking
 * it, so Enter asks about it, and only a second Enter or the arrow keys count as a yes.
 */
type Confirmation = "needed" | "asked" | "given";

/**
 * The box where an ingredient is typed. It understands "2 cups flour", and lists matching
 * products, cuts and sub recipes, plus ways to add something new.
 */
export function IngredientCombobox({
  kitchen,
  recipeId,
  text,
  isInvalid,
  autoFocus,
  onTextChange,
  onChoose,
  onLeave,
}: IngredientComboboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedId, setHighlightedId] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation>("needed");

  const { name } = parseIngredientText(text);
  const showsList = isOpen && name !== "";
  const options = showsList ? listIngredientOptions(kitchen, name, recipeId) : [];
  const highlighted = options.find(({ id }) => id === highlightedId);

  const choose = (choice: IngredientChoice) => {
    setIsOpen(false);
    onChoose(choice);
  };

  const pressEnter = (event: KeyboardEvent) => {
    // Without this, the list would link the highlighted match without asking.
    event.preventDefault();
    // Holding the key down repeats it, and that isn't a second yes.
    if (event.repeat || !highlighted) return;
    if (highlighted.question && confirmation === "needed") setConfirmation("asked");
    else choose(highlighted.choice);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!showsList || event.nativeEvent.isComposing) return;
    switch (event.key) {
      case "Enter":
        pressEnter(event);
        break;
      case "ArrowUp":
      case "ArrowDown":
        setConfirmation("given");
        break;
      case "Escape":
        // Closes the list only, not the dialog the form may be in.
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        break;
    }
  };

  return (
    <Command
      // cmdk names the input after this label.
      label="Ingredient"
      shouldFilter={false}
      loop
      // A mouse resting on the list must not change what Enter says yes to.
      disablePointerSelection
      value={highlightedId}
      onValueChange={setHighlightedId}
      onKeyDown={handleKeyDown}
      className="relative h-auto overflow-visible bg-transparent"
    >
      <CommandPrimitive.Input
        asChild
        value={text}
        onValueChange={(value) => {
          setIsOpen(true);
          setConfirmation("needed");
          onTextChange(value);
        }}
      >
        <Input
          aria-invalid={isInvalid}
          placeholder="Type an ingredient"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus={autoFocus}
          onFocus={(event) => event.target.select()}
          onBlur={() => {
            setIsOpen(false);
            onLeave();
          }}
        />
      </CommandPrimitive.Input>
      {showsList && (
        <div
          // Keeps focus in the box, so the list doesn't close before the tap counts.
          onMouseDown={(event) => event.preventDefault()}
          className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-lg border bg-popover shadow-lg"
        >
          {confirmation === "asked" && highlighted?.question && (
            <p role="alert" className="border-b px-3 py-2 text-sm font-semibold">
              {highlighted.question}{" "}
              <span className="font-normal">Press Enter again for yes, or tap another.</span>
            </p>
          )}
          <CommandList className="max-h-72">
            {options.map((option) => (
              <OptionItem key={option.id} option={option} onSelect={() => choose(option.choice)} />
            ))}
          </CommandList>
        </div>
      )}
    </Command>
  );
}

interface OptionItemProps {
  option: IngredientOption;
  onSelect: () => void;
}

function OptionItem({ option, onSelect }: OptionItemProps) {
  const { id, title, detail, aside } = option;
  return (
    <CommandItem
      value={id}
      onSelect={onSelect}
      className="justify-between rounded-none px-3 hover:bg-muted"
    >
      <span>
        {title}
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
      {aside && <span className="font-semibold tabular-nums">{aside}</span>}
    </CommandItem>
  );
}

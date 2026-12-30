"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { splitAllergyPhrase } from "@/domain/guest-allergies";
import { cn } from "@/lib/utils";

import {
  allergiesHref,
  type AllergyChip,
  asTypedEntry,
  type GuestAllergyResults,
} from "../guest-allergy-search";

interface GuestAllergyFormProps {
  entries: string[];
  results: Pick<GuestAllergyResults, "chips" | "unknownFood" | "servedCount" | "plateCount">;
}

/** Asks what a guest is allergic to, by tapping common allergens or typing anything. */
export function GuestAllergyForm({ entries, results }: GuestAllergyFormProps) {
  const { chips, unknownFood, servedCount, plateCount } = results;
  const router = useRouter();
  const [text, setText] = useState("");
  const withoutUnknown = entries.filter((entry) => entry !== unknownFood?.food);
  const show = (nextEntries: string[]) => router.push(allergiesHref(nextEntries));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const foods = splitAllergyPhrase(text);
    if (foods.length === 0) return;
    setText("");
    show([...withoutUnknown, ...foods]);
  };
  const toggle = ({ entry, isOn }: AllergyChip) =>
    show(isOn ? entries.filter((other) => other !== entry) : [...withoutUnknown, entry]);

  return (
    <section
      aria-label="Guest allergy check"
      className="flex flex-col gap-2.5 rounded-xl bg-card p-3.5"
    >
      <h1 className="font-semibold">What is the guest allergic to?</h1>
      <form onSubmit={submit} className="flex gap-2.5">
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Guest allergies"
          placeholder="Dairy, shellfish, garlic"
          autoComplete="off"
          autoCapitalize="off"
          enterKeyHint="search"
        />
        <Button>Check</Button>
      </form>

      {unknownFood && (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="w-full text-sm text-destructive">
            I don’t know “{unknownFood.food}”, so there’s no list yet.{" "}
            {unknownFood.suggestions.length > 0
              ? "Did you mean:"
              : "Try another word, or check it as typed."}
          </p>
          {unknownFood.suggestions.map((suggestion) => (
            <Button
              key={suggestion}
              size="sm"
              onClick={() => show([...withoutUnknown, suggestion])}
            >
              {suggestion}
            </Button>
          ))}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => show([...withoutUnknown, asTypedEntry(unknownFood.food)])}
          >
            Check “{unknownFood.food}” as typed
          </Button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <Button
            key={chip.entry}
            size="sm"
            variant="secondary"
            aria-pressed={chip.isOn}
            onClick={() => toggle(chip)}
            className={cn(
              "rounded-full",
              chip.isOn && "bg-foreground text-white hover:bg-foreground/90",
            )}
          >
            {chip.label}
          </Button>
        ))}
      </div>

      <div className="flex items-center gap-4 text-xs text-muted-foreground">
        <span className="flex-1">
          Checks {servedCount} of {plateCount} {plateCount === 1 ? "dish" : "dishes"}
        </span>
        {entries.length > 0 && (
          <Link href="/nutrition" className="text-sm font-semibold text-link">
            Clear
          </Link>
        )}
        <Link href="/nutrition/menu" className="text-sm font-semibold text-link">
          Choose menu dishes
        </Link>
      </div>
    </section>
  );
}

"use client";

import { type FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { useVoice } from "../voice-context";

/** Shows what was heard, asks when a name is unclear, and takes typed commands too. */
export function VoiceBar() {
  const { isOpen, message, question, questionsAfterThis, close, runCommand, answerQuestion } =
    useVoice();
  const [command, setCommand] = useState("");
  if (!isOpen) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    runCommand(command);
    setCommand("");
  };

  const hasSeveralOptions = question !== null && question.options.length > 1;
  return (
    <section
      aria-label="Voice control"
      className="flex flex-col gap-2 rounded-xl bg-card px-3.5 py-2.5"
    >
      <div className="flex items-start justify-between gap-3">
        <p aria-live="polite" className="pt-1.5 text-sm font-semibold">
          {question
            ? `“${question.spokenName}” – ${hasSeveralOptions ? "which one?" : "did you mean this?"}`
            : message}
        </p>
        <Button variant="link" size="sm" className="text-link" onClick={close}>
          Close
        </Button>
      </div>

      {question && (
        <div className="flex flex-wrap gap-2">
          {question.options.map((option) => (
            <Button
              key={option.productId}
              size="sm"
              onClick={() => answerQuestion(option.productId)}
            >
              {option.name}
            </Button>
          ))}
          <Button size="sm" variant="secondary" onClick={() => answerQuestion(null)}>
            {hasSeveralOptions ? "None of these" : "No"}
          </Button>
          {questionsAfterThis > 0 && (
            <p className="w-full text-xs text-muted-foreground">
              {questionsAfterThis} more to answer after this
            </p>
          )}
        </div>
      )}

      <form onSubmit={submit} className="flex gap-2">
        <Input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          aria-label="Command"
          placeholder="butter 12 pounds"
          autoComplete="off"
        />
        <Button>Go</Button>
      </form>
      <p className="text-xs text-muted-foreground">
        Try “triple it”, “make 40 plates”, “butter 12 pounds”, “start count”, “show vinaigrettes” or
        “show my order”.
      </p>
    </section>
  );
}

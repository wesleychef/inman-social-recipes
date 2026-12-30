"use client";

import { Mic } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { useVoice } from "../voice-context";

export function MicrophoneButton() {
  const { isListening, toggleMicrophone } = useVoice();
  return (
    <Button
      size="icon"
      onClick={toggleMicrophone}
      aria-label={isListening ? "Stop listening" : "Voice control"}
      className={cn("rounded-full", isListening && "animate-pulse bg-alert text-white")}
    >
      <Mic />
    </Button>
  );
}

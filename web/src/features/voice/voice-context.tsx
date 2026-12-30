"use client";

/**
 * Voice control for the whole app. The provider sits in the layout, listens, sends what it
 * hears to the server and shows the answer. Pages register what they can do with
 * `useVoicePage`, so a command such as "double it" reaches the recipe on screen.
 */

import { useParams, usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";

import type { Unit } from "@/domain/units";
import type { VoiceContext as SpokenContext, VoiceQuestion } from "@/domain/voice/voice-types";
import { undoRecordStock } from "@/features/inventory/count-actions";
import { rememberUndo, undoLastChange } from "@/lib/undo-store";

import {
  answerVoiceQuestion,
  type PageIntent,
  runVoiceCommand,
  type VoiceResponse,
} from "./actions";
import { useSpeechRecognition } from "./use-speech-recognition";

/** What the page on screen can do when spoken to. */
export interface VoicePage {
  scaleRecipe?: (scale: number, batchUnit?: Unit) => void;
  openYieldPicker?: (ingredientIndex: number) => void;
  /** The item on screen in a one-by-one count. */
  countingProductId?: string;
  moveGuidedCount?: (step: "next" | "previous" | "finish") => void;
}

interface VoiceControls {
  isOpen: boolean;
  isListening: boolean;
  /** True until a command is done and the page shows what it changed. */
  isRunningCommand: boolean;
  message: string;
  /** The question waiting for an answer, and how many follow it. */
  question: VoiceQuestion | null;
  questionsAfterThis: number;
  open: () => void;
  close: () => void;
  toggleMicrophone: () => void;
  runCommand: (transcript: string) => void;
  answerQuestion: (productId: string | null) => void;
  registerPage: (page: VoicePage) => () => void;
}

const VoiceControlsContext = createContext<VoiceControls | null>(null);

const FIRST_MESSAGE = "Say or type a command";
const MICROPHONE_UNAVAILABLE =
  "The microphone isn’t available here. Tap the mic on your keyboard and speak, or type.";

function screenFor(pathname: string): SpokenContext["screen"] {
  if (pathname.startsWith("/nutrition")) return "nutrition";
  if (pathname.startsWith("/inventory")) return "inventory";
  if (pathname.startsWith("/order")) return "order";
  return "recipes";
}

function inventoryViewFor(pathname: string): SpokenContext["inventoryView"] {
  if (pathname.startsWith("/inventory/past")) return "past";
  if (pathname.startsWith("/inventory/sizes")) return "sizes";
  return "current";
}

export function VoiceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ recipeId?: string }>();
  const pageRef = useRef<VoicePage>({});

  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState(FIRST_MESSAGE);
  const [questions, setQuestions] = useState<VoiceQuestion[]>([]);
  // Pending until the page shows what a command saved, not only until the answer is back.
  const [isRunningCommand, startCommand] = useTransition();
  const question = questions[0] ?? null;

  const describeContext = (): SpokenContext => ({
    screen: screenFor(pathname),
    openRecipeId: pathname.startsWith("/recipes/") ? (params.recipeId ?? null) : null,
    inventoryView: inventoryViewFor(pathname),
    countingProductId: pageRef.current.countingProductId ?? null,
    pendingQuestion: question,
  });

  const handlePageIntent = (intent: PageIntent): string | null => {
    const page = pageRef.current;
    switch (intent.type) {
      case "undo":
        return undoLastChange() ? "undone" : "nothing to undo";
      case "scaleRecipe":
        page.scaleRecipe?.(intent.scale, intent.batchUnit);
        return null;
      case "guidedCount":
        page.moveGuidedCount?.(intent.step);
        return null;
      case "openYieldPicker":
        page.openYieldPicker?.(intent.ingredientIndex);
        return null;
    }
  };

  const handleResponse = (heard: string, response: VoiceResponse, remaining: VoiceQuestion[]) => {
    const { savedStock, pageIntents, navigateTo } = response;
    if (savedStock.length > 0) {
      rememberUndo(() => {
        startCommand(async () => {
          for (const { productId, previous } of savedStock) {
            await undoRecordStock(productId, previous);
          }
        });
      });
      // A count for the item on screen moves on to the next one by itself.
      if (savedStock.some(({ productId }) => productId === pageRef.current.countingProductId)) {
        pageRef.current.moveGuidedCount?.("next");
      }
    }
    const pageReplies = pageIntents.map(handlePageIntent).filter((text) => text !== null);
    const reply = pageReplies[0] ?? response.reply;
    setQuestions([...response.questions, ...remaining]);
    setMessage(heard ? `“${heard}” – ${reply}` : reply);
    if (navigateTo) router.push(navigateTo);
  };

  const runCommand = (transcript: string) => {
    const heard = transcript.trim();
    if (!heard) return;
    setMessage(`“${heard}”…`);
    startCommand(async () => {
      try {
        const response = await runVoiceCommand(heard, describeContext());
        // Saying "yes" or "no" answers one question and leaves the rest waiting.
        const wasAnswer = question !== null && response.questions.length === 0;
        handleResponse(heard, response, wasAnswer ? questions.slice(1) : []);
      } catch (error) {
        console.error("Voice command failed", error);
        setMessage("That didn’t go through. Check your connection and try again.");
      }
    });
  };

  const answerQuestion = (productId: string | null) => {
    if (!question) return;
    const remaining = questions.slice(1);
    if (productId === null) {
      setQuestions(remaining);
      setMessage("Not counted");
      return;
    }
    startCommand(async () => {
      try {
        const response = await answerVoiceQuestion(question, productId, describeContext());
        handleResponse("", response, remaining);
      } catch (error) {
        console.error("Voice answer failed", error);
        toast.error("That didn’t save. Check your connection and try again.");
      }
    });
  };

  const { isListening, start, stop } = useSpeechRecognition({
    onPartial: setMessage,
    onPhrase: runCommand,
    onUnavailable: () => setMessage(MICROPHONE_UNAVAILABLE),
  });

  const registerPage = useCallback((page: VoicePage) => {
    pageRef.current = page;
    return () => {
      // Another page may have registered already, so only clear this one.
      if (pageRef.current === page) pageRef.current = {};
    };
  }, []);

  const controls: VoiceControls = {
    isOpen,
    isListening,
    isRunningCommand,
    message: isListening && message === FIRST_MESSAGE ? "Listening…" : message,
    question,
    questionsAfterThis: Math.max(0, questions.length - 1),
    open: () => setIsOpen(true),
    close: () => {
      stop();
      setIsOpen(false);
      setMessage(FIRST_MESSAGE);
      setQuestions([]);
    },
    toggleMicrophone: () => {
      setIsOpen(true);
      if (isListening) stop();
      else start();
    },
    runCommand,
    answerQuestion,
    registerPage,
  };

  return <VoiceControlsContext value={controls}>{children}</VoiceControlsContext>;
}

export function useVoice(): VoiceControls {
  const controls = useContext(VoiceControlsContext);
  if (!controls) throw new Error("useVoice needs to be inside a VoiceProvider");
  return controls;
}

/** Tells voice control what this page can do for as long as it is on screen. */
export function useVoicePage(page: VoicePage): void {
  const { registerPage } = useVoice();
  const { scaleRecipe, openYieldPicker, countingProductId, moveGuidedCount } = page;
  const stablePage = useMemo(
    () => ({ scaleRecipe, openYieldPicker, countingProductId, moveGuidedCount }),
    [scaleRecipe, openYieldPicker, countingProductId, moveGuidedCount],
  );
  useEffect(() => registerPage(stablePage), [registerPage, stablePage]);
}

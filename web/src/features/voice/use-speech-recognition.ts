"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * The parts of the browser's speech recognition this app uses. TypeScript doesn't include
 * types for it, because browsers don't all support it yet.
 */
interface SpeechRecognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean } & ArrayLike<{ transcript: string }>>;
}

type SpeechRecognizerConstructor = new () => SpeechRecognizer;

function findSpeechRecognizer(): SpeechRecognizerConstructor | null {
  const browser = window as unknown as {
    SpeechRecognition?: SpeechRecognizerConstructor;
    webkitSpeechRecognition?: SpeechRecognizerConstructor;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition ?? null;
}

const MICROPHONE_BLOCKED_ERRORS = ["not-allowed", "audio-capture", "service-not-allowed"];

interface SpeechHandlers {
  /** Words as they are heard, which may still change. */
  onPartial: (transcript: string) => void;
  /** A finished phrase. */
  onPhrase: (transcript: string) => void;
  onUnavailable: () => void;
}

/** Listens through the microphone until it is stopped. */
export function useSpeechRecognition(handlers: SpeechHandlers) {
  const [isListening, setIsListening] = useState(false);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);

  // Keeps the latest handlers without restarting the microphone when they change.
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  const stop = useCallback(() => {
    recognizerRef.current?.stop();
    setIsListening(false);
  }, []);

  const start = useCallback(() => {
    const Recognizer = findSpeechRecognizer();
    if (!Recognizer) {
      handlersRef.current.onUnavailable();
      return;
    }
    const recognizer = new Recognizer();
    recognizer.lang = "en-US";
    recognizer.continuous = true;
    recognizer.interimResults = true;
    recognizer.onstart = () => setIsListening(true);
    recognizer.onend = () => setIsListening(false);
    recognizer.onerror = ({ error }) => {
      if (!MICROPHONE_BLOCKED_ERRORS.includes(error)) return;
      setIsListening(false);
      handlersRef.current.onUnavailable();
    };
    recognizer.onresult = ({ results, resultIndex }) => {
      for (const result of Array.from(results).slice(resultIndex)) {
        const { transcript } = result[0];
        if (result.isFinal) handlersRef.current.onPhrase(transcript);
        else handlersRef.current.onPartial(transcript);
      }
    };
    recognizerRef.current = recognizer;
    recognizer.start();
  }, []);

  useEffect(() => stop, [stop]);

  return { isListening, start, stop };
}

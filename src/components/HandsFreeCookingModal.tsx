/**
 * Hands-Free Step-by-Step Cooking Mode modal featuring built-in step countdown timers,
 * Web Audio completion chime, optional browser speech read-aloud for messy-hands cooking,
 * keyboard navigation, and 1-click meal completion logging grams & money saved.
 */

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { GeneratedRecipe } from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';

interface HandsFreeCookingModalProps {
  recipe: GeneratedRecipe | null;
  onClose: () => void;
  onCompleteMealRescue: (
    recipe: GeneratedRecipe,
    consumeRescuedFromPantry: boolean
  ) => Promise<void>;
}

/**
 * Formats seconds into MM:SS tabular countdown display.
 */
export function formatTimerDisplay(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Plays a gentle dual-tone Web Audio kitchen timer chime without external audio assets.
 */
function playKitchenTimerChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.22);
      gain.gain.setValueAtTime(0.18, now + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.22 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.22);
      osc.stop(now + idx * 0.22 + 0.36);
    });
  } catch {
    // Ignore audio context restriction if browser blocks sound
  }
}

/**
 * Renders the full-focus Hands-Free Step-by-Step Cooking Mode dialog.
 */
export function HandsFreeCookingModal({
  recipe,
  onClose,
  onCompleteMealRescue,
}: HandsFreeCookingModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [consumeFromPantry, setConsumeFromPantry] = useState(true);
  const [isCompleting, setIsCompleting] = useState(false);

  const steps = recipe?.steps || [];
  const currentStep = steps[stepIndex];

  useEffect(() => {
    if (!recipe) return;
    setStepIndex(0);
    const firstTimer = recipe.steps[0]?.timerSeconds || 0;
    setRemainingSeconds(firstTimer);
    setIsTimerRunning(false);
  }, [recipe]);

  useEffect(() => {
    if (!currentStep) return;
    setRemainingSeconds(currentStep.timerSeconds || 0);
    setIsTimerRunning(false);

    if (voiceEnabled && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        `Step ${stepIndex + 1}. ${currentStep.instruction}`
      );
      utterance.rate = 0.98;
      window.speechSynthesis.speak(utterance);
    }
  }, [stepIndex, currentStep, voiceEnabled]);

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setIsTimerRunning(false);
          playKitchenTimerChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isTimerRunning]);

  useEffect(() => {
    if (!recipe) return;
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowRight' && stepIndex < steps.length - 1) {
        setStepIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [recipe, stepIndex, steps.length]);

  if (!recipe || !currentStep) {
    return null;
  }

  /**
   * Logs completion of the rescued meal, updates food & money saved counters, and closes modal.
   */
  const handleFinishMeal = async (): Promise<void> => {
    logFunctionCall({
      functionName: 'HandsFreeCookingModal.handleFinishMeal',
      moduleName: 'HandsFreeCookingModal',
      inputSummary: {
        recipeTitle: recipe.title,
        estimatedGramsSaved: recipe.estimatedGramsSaved,
        consumeFromPantry,
      },
      status: 'started',
    });
    setIsCompleting(true);
    try {
      await onCompleteMealRescue(recipe, consumeFromPantry);
      onClose();
    } finally {
      setIsCompleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cooking-mode-title"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 sm:p-8 my-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-emerald-800 font-mono-tabular">
              Hands-Free Cooking Mode · Step {stepIndex + 1} of {steps.length} · Use ← / → arrow
              keys
            </p>
            <h2
              id="cooking-mode-title"
              className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1"
            >
              {recipe.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                voiceEnabled
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {voiceEnabled ? 'Voice On' : 'Read Aloud'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Exit cooking mode"
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Step Progress Strip */}
        <div className="grid grid-cols-12 gap-1.5 mt-4">
          {steps.map((s, idx) => (
            <button
              key={s.stepNumber}
              type="button"
              onClick={() => setStepIndex(idx)}
              style={{ gridColumn: `span ${Math.max(1, Math.floor(12 / Math.max(1, steps.length)))}` }}
              aria-label={`Go to step ${idx + 1}`}
              className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                idx <= stepIndex ? 'bg-emerald-700' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {/* Active Step Instruction */}
        <div className="py-8">
          <p className="text-xl sm:text-2xl font-medium text-slate-900 leading-relaxed">
            {currentStep.instruction}
          </p>
        </div>

        {/* Built-In Step Timer Control */}
        <div className="p-5 rounded-xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400">Step Timer</p>
            <p className="text-3xl font-bold font-mono-tabular tracking-tight mt-0.5">
              {formatTimerDisplay(remainingSeconds)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (remainingSeconds === 0) {
                  setRemainingSeconds(currentStep.timerSeconds || 60);
                }
                setIsTimerRunning((r) => !r);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isTimerRunning ? 'Pause' : remainingSeconds > 0 ? 'Start Timer' : 'Start 1:00'}
            </button>

            <button
              type="button"
              onClick={() => setRemainingSeconds((s) => s + 30)}
              className="px-3 py-2 text-xs font-mono-tabular bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              +30s
            </button>

            <button
              type="button"
              onClick={() => {
                setIsTimerRunning(false);
                setRemainingSeconds(currentStep.timerSeconds || 0);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Zero-Waste Chef Tip */}
        <div className="mt-5 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">Zero-Waste Chef Tip: </span>
          {recipe.zeroWasteChefTip}
        </div>

        {/* Navigation & Complete Rescue Footer */}
        <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous Step
          </button>

          {stepIndex < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Next Step
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consumeFromPantry}
                  onChange={(e) => setConsumeFromPantry(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                />
                Mark rescued items used in pantry
              </label>

              <button
                type="button"
                disabled={isCompleting}
                onClick={handleFinishMeal}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isCompleting
                  ? 'Logging Rescue...'
                  : `Finish & Log ${recipe.estimatedGramsSaved}g Saved`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

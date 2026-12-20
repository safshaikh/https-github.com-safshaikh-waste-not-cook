/**
 * Structured JSON logging utility for recording all function invocations
 * and server-side Gemini API calls (model, prompt, config, output).
 */

export interface FunctionLogEntry {
  event: 'function_call';
  timestamp: string;
  functionName: string;
  moduleName: string;
  inputSummary: Record<string, unknown>;
  status: 'started' | 'completed' | 'failed';
  outputSummary?: Record<string, unknown>;
  errorMessage?: string;
}

export interface GeminiCallLogEntry {
  event: 'gemini_call';
  timestamp: string;
  operation: string;
  model: string;
  prompt: string;
  config: Record<string, unknown>;
  output: unknown;
  durationMs: number;
  status: 'completed' | 'failed';
  errorMessage?: string;
}

/**
 * Emits a structured JSON log record for an application function call.
 */
export function logFunctionCall(entry: Omit<FunctionLogEntry, 'event' | 'timestamp'>): void {
  const payload: FunctionLogEntry = {
    event: 'function_call',
    timestamp: new Date().toISOString(),
    ...entry,
  };
  console.info(JSON.stringify(payload));
}

/**
 * Emits a structured JSON log record for a Gemini API interaction including
 * model, prompt, generation config, and parsed or raw output.
 */
export function logGeminiCall(entry: Omit<GeminiCallLogEntry, 'event' | 'timestamp'>): void {
  const payload: GeminiCallLogEntry = {
    event: 'gemini_call',
    timestamp: new Date().toISOString(),
    ...entry,
  };
  console.info(JSON.stringify(payload));
}

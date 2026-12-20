/**
 * Shared server-side Gemini SDK client factory enforcing server-only API key usage
 * and AI Studio Build telemetry headers.
 */

import { GoogleGenAI } from '@google/genai';
import { logFunctionCall } from '../utils/structuredLogger.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

/**
 * Returns an initialized server-side GoogleGenAI instance configured with
 * process.env.GEMINI_API_KEY and the required User-Agent header.
 */
export function getServerGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY || '';
  logFunctionCall({
    functionName: 'getServerGeminiClient',
    moduleName: 'geminiClient',
    inputSummary: { hasApiKey: Boolean(apiKey) },
    status: apiKey ? 'completed' : 'failed',
    errorMessage: apiKey ? undefined : 'Missing GEMINI_API_KEY environment variable',
  });

  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please verify your API key in Settings > Secrets.'
    );
  }

  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }

  return cachedClient;
}

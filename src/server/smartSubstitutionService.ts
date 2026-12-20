/**
 * Server-side Smart Substitution ("Cook Without Shopping") feature that calculates
 * practical culinary replacements for missing recipe ingredients using available
 * pantry inventory and household staples.
 */

import { APP_CONFIG } from '../config/appConfig.ts';
import type { SmartSubstitutionResult } from '../types/kitchen.ts';
import { logFunctionCall, logGeminiCall } from '../utils/structuredLogger.ts';
import { getServerGeminiClient } from './geminiClient.ts';

export interface SmartSubstitutionInput {
  missingIngredient: string;
  recipeTitle: string;
  availableIngredients: string[];
  dietaryFilter: string;
  allergenNotes: string;
}

const SUBSTITUTION_SCHEMA = {
  type: 'object',
  properties: {
    missingIngredient: { type: 'string' },
    bestSubstitute: {
      type: 'string',
      description: 'Best replacement built from the user pantry or basic staples.',
    },
    ratioInstruction: {
      type: 'string',
      description: 'Exact measurement swap ratio and preparation adjustment.',
    },
    flavorImpact: {
      type: 'string',
      description: 'Brief note on texture and flavor impact in this dish.',
    },
    usesAvailableItem: {
      type: 'boolean',
      description: 'True if the substitute uses items currently in the user pantry or staples.',
    },
  },
  required: [
    'missingIngredient',
    'bestSubstitute',
    'ratioInstruction',
    'flavorImpact',
    'usesAvailableItem',
  ],
};

/**
 * Queries Gemini Interactions API for a tailored culinary substitute so the user
 * can finish cooking a recipe without making a grocery trip.
 */
export async function generateSmartSubstitution(
  input: SmartSubstitutionInput
): Promise<SmartSubstitutionResult> {
  const startedAt = Date.now();
  logFunctionCall({
    functionName: 'generateSmartSubstitution',
    moduleName: 'smartSubstitutionService',
    inputSummary: {
      missingIngredient: input.missingIngredient,
      recipeTitle: input.recipeTitle,
      availableCount: input.availableIngredients.length,
    },
    status: 'started',
  });

  const ai = getServerGeminiClient();
  const model = APP_CONFIG.MODELS.SMART_SUBSTITUTION;
  const systemInstruction =
    'You are a culinary food scientist specializing in zero-trip home substitutions. ' +
    'Recommend an accurate substitute using ONLY what the cook already has in their pantry plus basic staples (' +
    APP_CONFIG.PANTRY_STAPLES.join(', ') +
    '), respecting dietary and allergen rules.';

  const prompt = [
    `Recipe: ${input.recipeTitle}`,
    `Missing ingredient to replace: ${input.missingIngredient}`,
    `Available pantry items: ${input.availableIngredients.join(', ') || 'basic staples only'}`,
    `Dietary filter: ${input.dietaryFilter || 'all'}`,
    `Allergens to avoid: ${input.allergenNotes || 'none'}`,
  ].join('\n');

  const config = {
    system_instruction: systemInstruction,
    generation_config: { thinking_level: APP_CONFIG.MODELS.THINKING_LEVEL },
    store: false,
  };

  try {
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
      ...config,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: SUBSTITUTION_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim() || '{}';
    const result = JSON.parse(rawText) as SmartSubstitutionResult;

    logGeminiCall({
      operation: 'generateSmartSubstitution',
      model,
      prompt,
      config,
      output: result,
      durationMs: Date.now() - startedAt,
      status: 'completed',
    });

    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logGeminiCall({
      operation: 'generateSmartSubstitution',
      model,
      prompt,
      config,
      output: null,
      durationMs: Date.now() - startedAt,
      status: 'failed',
      errorMessage: message,
    });
    throw error;
  }
}

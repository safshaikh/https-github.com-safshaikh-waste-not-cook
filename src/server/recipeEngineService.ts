/**
 * Server-side AI Recipe Engine feature using Gemini Interactions API to generate
 * zero-waste recipes ranked by soon-to-expire ingredients, complete with macros,
 * smart substitutions, Zero-Waste Chef Tips, and step-by-step timer durations.
 */

import { APP_CONFIG } from '../config/appConfig.ts';
import type { DietaryFilter, GeneratedRecipe, PantryItemRecord } from '../types/kitchen.ts';
import { logFunctionCall, logGeminiCall } from '../utils/structuredLogger.ts';
import { getServerGeminiClient } from './geminiClient.ts';

export interface GenerateRecipesInput {
  pantryItems: Pick<
    PantryItemRecord,
    'name' | 'quantityLabel' | 'daysUntilExpiry' | 'estimatedGrams' | 'estimatedCostCents'
  >[];
  dietaryFilter: DietaryFilter;
  allergenNotes: string;
  maxPrepMinutes: number;
}

const RECIPE_ARRAY_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Appetizing culinary recipe title.' },
      summary: {
        type: 'string',
        description: 'Concise 1-2 sentence description highlighting rescued ingredients.',
      },
      readyInMinutes: {
        type: 'integer',
        description: 'Total preparation and cooking time in minutes.',
      },
      servings: { type: 'integer', description: 'Number of servings produced.' },
      macros: {
        type: 'object',
        properties: {
          calories: { type: 'integer' },
          proteinGrams: { type: 'integer' },
          carbsGrams: { type: 'integer' },
          fatGrams: { type: 'integer' },
        },
        required: ['calories', 'proteinGrams', 'carbsGrams', 'fatGrams'],
      },
      rescuedIngredients: {
        type: 'array',
        items: { type: 'string' },
        description: 'Exact names of user pantry items rescued by this recipe.',
      },
      missedIngredients: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            amount: { type: 'string' },
            smartSubstitute: {
              type: 'string',
              description:
                'Actionable culinary substitute using available pantry items or common staples so the user can cook without shopping.',
            },
          },
          required: ['name', 'amount', 'smartSubstitute'],
        },
      },
      ingredients: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            amount: { type: 'string' },
            inPantry: { type: 'boolean' },
            isUrgentRescue: { type: 'boolean' },
            substituteSuggestion: { type: 'string' },
          },
          required: ['name', 'amount', 'inPantry', 'isUrgentRescue'],
        },
      },
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            stepNumber: { type: 'integer' },
            instruction: { type: 'string' },
            timerSeconds: {
              type: 'integer',
              description:
                'Active cooking/simmering/resting countdown in seconds for this step, or 0 if purely prep.',
            },
          },
          required: ['stepNumber', 'instruction', 'timerSeconds'],
        },
      },
      zeroWasteChefTip: {
        type: 'string',
        description:
          'Concrete culinary technique to utilize stems, peels, rinds, stale crumbs, or cooking liquid from these specific ingredients.',
      },
      estimatedGramsSaved: {
        type: 'integer',
        description: 'Estimated grams of expiring food rescued by cooking this dish.',
      },
      estimatedCentsSaved: {
        type: 'integer',
        description: 'Estimated monetary value in US cents saved from going to waste.',
      },
    },
    required: [
      'title',
      'summary',
      'readyInMinutes',
      'servings',
      'macros',
      'rescuedIngredients',
      'missedIngredients',
      'ingredients',
      'steps',
      'zeroWasteChefTip',
      'estimatedGramsSaved',
      'estimatedCentsSaved',
    ],
  },
};

/**
 * Computes a deterministic expiry urgency score for a generated recipe based on
 * how many soon-to-expire pantry ingredients it rescues.
 */
export function computeRecipeUrgencyScore(
  rescuedIngredients: string[],
  pantryItems: GenerateRecipesInput['pantryItems']
): number {
  logFunctionCall({
    functionName: 'computeRecipeUrgencyScore',
    moduleName: 'recipeEngineService',
    inputSummary: {
      rescuedCount: rescuedIngredients.length,
      pantryCount: pantryItems.length,
    },
    status: 'started',
  });

  let score = 0;
  for (const rescued of rescuedIngredients) {
    const normalized = rescued.trim().toLowerCase();
    const match = pantryItems.find(
      (p) =>
        normalized.includes(p.name.trim().toLowerCase()) ||
        p.name.trim().toLowerCase().includes(normalized)
    );
    if (!match) {
      score += 10;
    } else if (match.daysUntilExpiry <= APP_CONFIG.THRESHOLDS.URGENT_EXPIRY_DAYS) {
      score += 45;
    } else if (match.daysUntilExpiry <= APP_CONFIG.THRESHOLDS.SOON_EXPIRY_DAYS) {
      score += 25;
    } else {
      score += 12;
    }
  }

  logFunctionCall({
    functionName: 'computeRecipeUrgencyScore',
    moduleName: 'recipeEngineService',
    inputSummary: { rescuedCount: rescuedIngredients.length },
    outputSummary: { urgencyScore: score },
    status: 'completed',
  });
  return score;
}

/**
 * Generates structured zero-waste recipes via Gemini Interactions API and ranks
 * them from highest expiry-rescue urgency to lowest.
 */
export async function generateZeroWasteRecipes(
  input: GenerateRecipesInput
): Promise<GeneratedRecipe[]> {
  const startedAt = Date.now();
  logFunctionCall({
    functionName: 'generateZeroWasteRecipes',
    moduleName: 'recipeEngineService',
    inputSummary: {
      pantryCount: input.pantryItems.length,
      dietaryFilter: input.dietaryFilter,
      allergenNotes: input.allergenNotes,
      maxPrepMinutes: input.maxPrepMinutes,
    },
    status: 'started',
  });

  const ai = getServerGeminiClient();
  const sortedPantry = [...input.pantryItems].sort(
    (a, b) => a.daysUntilExpiry - b.daysUntilExpiry
  );

  const pantryDescription = sortedPantry
    .map(
      (item) =>
        `- ${item.name} (${item.quantityLabel}, expires in ${item.daysUntilExpiry} day(s), ~${item.estimatedGrams}g, ~$${(
          item.estimatedCostCents / 100
        ).toFixed(2)})`
    )
    .join('\n');

  const systemInstruction =
    'You are an executive zero-waste culinary chef. Generate practical, accurate, restaurant-caliber home recipes that prioritize rescuing ingredients expiring soonest. ' +
    'Assume basic pantry staples (' +
    APP_CONFIG.PANTRY_STAPLES.join(', ') +
    ') are available. Keep missedIngredients to 0-2 items per recipe, and always provide a real culinary smartSubstitute using what the user already has so they can cook without shopping. ' +
    'Include realistic timerSeconds on active cooking steps and a specific Zero-Waste Chef Tip for scraps, stems, peels, or stale items.';

  const prompt = [
    `Generate ${APP_CONFIG.THRESHOLDS.RECIPES_PER_GENERATION} distinct zero-waste recipes using these available ingredients (ordered by spoilage urgency):`,
    pantryDescription,
    `Dietary requirement: ${input.dietaryFilter}.`,
    `Allergens to strictly exclude: ${input.allergenNotes.trim() || 'none'}.`,
    `Maximum total prep + cook time: ${input.maxPrepMinutes} minutes.`,
  ].join('\n\n');

  const model = APP_CONFIG.MODELS.RECIPE_ENGINE;
  const interactionConfig = {
    system_instruction: systemInstruction,
    generation_config: { thinking_level: APP_CONFIG.MODELS.THINKING_LEVEL },
    response_format: {
      type: 'text' as const,
      mime_type: 'application/json',
      schema: RECIPE_ARRAY_SCHEMA,
    },
    store: false,
  };

  try {
    const interaction = await ai.interactions.create({
      model,
      input: prompt,
      ...interactionConfig,
    });

    const rawText = interaction.output_text?.trim() || '[]';
    const parsed = JSON.parse(rawText) as Omit<GeneratedRecipe, 'id' | 'urgencyScore'>[];

    const enriched: GeneratedRecipe[] = parsed
      .map((recipe, index) => {
        const urgencyScore = computeRecipeUrgencyScore(
          recipe.rescuedIngredients || [],
          sortedPantry
        );
        return {
          ...recipe,
          id: `recipe_${Date.now()}_${index}`,
          urgencyScore,
        };
      })
      .sort((a, b) => b.urgencyScore - a.urgencyScore);

    logGeminiCall({
      operation: 'generateZeroWasteRecipes',
      model,
      prompt,
      config: {
        system_instruction: systemInstruction,
        generation_config: interactionConfig.generation_config,
        store: false,
      },
      output: enriched,
      durationMs: Date.now() - startedAt,
      status: 'completed',
    });

    return enriched;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logGeminiCall({
      operation: 'generateZeroWasteRecipes',
      model,
      prompt,
      config: {
        system_instruction: systemInstruction,
        generation_config: interactionConfig.generation_config,
        store: false,
      },
      output: null,
      durationMs: Date.now() - startedAt,
      status: 'failed',
      errorMessage: message,
    });
    throw error;
  }
}

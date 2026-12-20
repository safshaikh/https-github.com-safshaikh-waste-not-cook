/**
 * Client-side HTTP gateway communicating exclusively with server-side Gemini API
 * endpoints (/api/recipes/generate, /api/recipes/substitute, /api/pantry/scan-image).
 */

import type {
  DietaryFilter,
  GeneratedRecipe,
  PantryItemRecord,
  ScannedIngredientCandidate,
  SmartSubstitutionResult,
} from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';

/**
 * Calls the backend AI Recipe Engine to generate expiry-prioritized zero-waste recipes.
 */
export async function fetchGeneratedRecipes(params: {
  pantryItems: PantryItemRecord[];
  dietaryFilter: DietaryFilter;
  allergenNotes: string;
  maxPrepMinutes: number;
}): Promise<GeneratedRecipe[]> {
  logFunctionCall({
    functionName: 'fetchGeneratedRecipes',
    moduleName: 'culinaryApiClient',
    inputSummary: {
      pantryCount: params.pantryItems.length,
      dietaryFilter: params.dietaryFilter,
      maxPrepMinutes: params.maxPrepMinutes,
    },
    status: 'started',
  });

  const response = await fetch('/api/recipes/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json()) as { recipes?: GeneratedRecipe[]; error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Failed to generate recipes.');
  }

  const recipes = data.recipes || [];
  logFunctionCall({
    functionName: 'fetchGeneratedRecipes',
    moduleName: 'culinaryApiClient',
    inputSummary: { pantryCount: params.pantryItems.length },
    outputSummary: { recipeCount: recipes.length },
    status: 'completed',
  });
  return recipes;
}

/**
 * Calls the backend Smart Substitution endpoint to find a no-shopping culinary swap.
 */
export async function fetchSmartSubstitution(params: {
  missingIngredient: string;
  recipeTitle: string;
  availableIngredients: string[];
  dietaryFilter: DietaryFilter;
  allergenNotes: string;
}): Promise<SmartSubstitutionResult> {
  logFunctionCall({
    functionName: 'fetchSmartSubstitution',
    moduleName: 'culinaryApiClient',
    inputSummary: {
      missingIngredient: params.missingIngredient,
      recipeTitle: params.recipeTitle,
    },
    status: 'started',
  });

  const response = await fetch('/api/recipes/substitute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json()) as {
    substitution?: SmartSubstitutionResult;
    error?: string;
  };
  if (!response.ok || !data.substitution) {
    throw new Error(data.error || 'Failed to compute smart substitution.');
  }

  logFunctionCall({
    functionName: 'fetchSmartSubstitution',
    moduleName: 'culinaryApiClient',
    inputSummary: { missingIngredient: params.missingIngredient },
    outputSummary: { bestSubstitute: data.substitution.bestSubstitute },
    status: 'completed',
  });
  return data.substitution;
}

/**
 * Sends a fridge, counter, or grocery receipt photo to the backend multimodal scanner.
 */
export async function scanPantryPhoto(params: {
  base64Data: string;
  mimeType: string;
  scanMode: 'fridge' | 'receipt';
}): Promise<ScannedIngredientCandidate[]> {
  logFunctionCall({
    functionName: 'scanPantryPhoto',
    moduleName: 'culinaryApiClient',
    inputSummary: { mimeType: params.mimeType, scanMode: params.scanMode },
    status: 'started',
  });

  const response = await fetch('/api/pantry/scan-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await response.json()) as {
    items?: ScannedIngredientCandidate[];
    error?: string;
  };
  if (!response.ok) {
    throw new Error(data.error || 'Failed to scan kitchen image.');
  }

  const items = data.items || [];
  logFunctionCall({
    functionName: 'scanPantryPhoto',
    moduleName: 'culinaryApiClient',
    inputSummary: { scanMode: params.scanMode },
    outputSummary: { detectedCount: items.length },
    status: 'completed',
  });
  return items;
}

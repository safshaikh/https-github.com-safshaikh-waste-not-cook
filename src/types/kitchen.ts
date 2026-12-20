/**
 * Shared TypeScript domain types for Waste-Not Cook features including
 * pantry items, AI-generated recipes, smart substitutions, shopping items,
 * rescue impact logs, and dietary filter preferences.
 */

import { DIETARY_FILTERS, PANTRY_CATEGORIES } from '../config/appConfig';

export type DietaryFilter = (typeof DIETARY_FILTERS)[number];
export type PantryCategory = (typeof PANTRY_CATEGORIES)[number];
export type PantrySource = 'manual' | 'camera' | 'receipt';

export interface PantryItemRecord {
  id: string;
  ownerId: string;
  name: string;
  quantityLabel: string;
  category: PantryCategory;
  daysUntilExpiry: number;
  estimatedGrams: number;
  estimatedCostCents: number;
  source: PantrySource;
}

export interface RecipeIngredientDetail {
  name: string;
  amount: string;
  inPantry: boolean;
  isUrgentRescue: boolean;
  substituteSuggestion?: string;
}

export interface RecipeStepDetail {
  stepNumber: number;
  instruction: string;
  timerSeconds: number;
}

export interface GeneratedRecipe {
  id: string;
  title: string;
  summary: string;
  readyInMinutes: number;
  servings: number;
  macros: {
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
  };
  urgencyScore: number;
  rescuedIngredients: string[];
  missedIngredients: {
    name: string;
    amount: string;
    smartSubstitute: string;
  }[];
  ingredients: RecipeIngredientDetail[];
  steps: RecipeStepDetail[];
  zeroWasteChefTip: string;
  estimatedGramsSaved: number;
  estimatedCentsSaved: number;
}

export interface SmartSubstitutionResult {
  missingIngredient: string;
  bestSubstitute: string;
  ratioInstruction: string;
  flavorImpact: string;
  usesAvailableItem: boolean;
}

export interface ScannedIngredientCandidate {
  name: string;
  quantityLabel: string;
  category: PantryCategory;
  daysUntilExpiry: number;
  estimatedGrams: number;
  estimatedCostCents: number;
}

export interface ShoppingItemRecord {
  id: string;
  ownerId: string;
  name: string;
  recipeTitle: string;
  checked: boolean;
  substituteHint: string;
}

export interface SavedRecipeRecord {
  id: string;
  ownerId: string;
  title: string;
  summary: string;
  readyInMinutes: number;
  servings: number;
  caloriesPerServing: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  rescuedCount: number;
  estimatedGramsSaved: number;
  estimatedCentsSaved: number;
  zeroWasteTip: string;
  ingredientsList: string[];
  stepsList: string[];
  stepTimersSeconds: number[];
}

export interface RescueLogRecord {
  id: string;
  ownerId: string;
  recipeTitle: string;
  gramsSaved: number;
  centsSaved: number;
  rescuedSummary: string;
  cookedAtIso?: string;
}

export interface UserKitchenSettings {
  ownerId: string;
  displayName: string;
  dietaryFilter: DietaryFilter;
  allergenNotes: string;
  maxPrepMinutes: number;
  totalGramsSaved: number;
  totalCentsSaved: number;
  mealsCookedCount: number;
}

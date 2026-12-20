/**
 * Expiry-ranked AI Recipe Results Grid displaying structured quantities, macros,
 * "Cook Without Shopping" Smart Substitutions, Zero-Waste Chef Tips, 1-tap shopping
 * list additions, bookmarking, and launch into Hands-Free Cooking Mode.
 */

import { useState } from 'react';
import {
  Bookmark,
  Check,
  ChefHat,
  Loader2,
  Play,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';
import { fetchSmartSubstitution } from '../services/culinaryApiClient';
import type {
  DietaryFilter,
  GeneratedRecipe,
  PantryItemRecord,
  SmartSubstitutionResult,
} from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';

interface RecipeResultsGridProps {
  recipes: GeneratedRecipe[];
  isGenerating: boolean;
  errorMessage: string;
  pantryItems: PantryItemRecord[];
  dietaryFilter: DietaryFilter;
  allergenNotes: string;
  savedTitles: Set<string>;
  onStartCooking: (recipe: GeneratedRecipe) => void;
  onBookmarkRecipe: (recipe: GeneratedRecipe) => Promise<void>;
  onAddMissedToShopping: (
    recipeTitle: string,
    missed: GeneratedRecipe['missedIngredients']
  ) => Promise<void>;
}

/**
 * Renders AI-generated zero-waste recipes ranked from highest spoilage-rescue score to lowest.
 */
export function RecipeResultsGrid({
  recipes,
  isGenerating,
  errorMessage,
  pantryItems,
  dietaryFilter,
  allergenNotes,
  savedTitles,
  onStartCooking,
  onBookmarkRecipe,
  onAddMissedToShopping,
}: RecipeResultsGridProps) {
  const [customSwaps, setCustomSwaps] = useState<Record<string, SmartSubstitutionResult>>({});
  const [loadingSwapKey, setLoadingSwapKey] = useState<string>('');
  const [addedShoppingIds, setAddedShoppingIds] = useState<Record<string, boolean>>({});
  const [customIngredientQuery, setCustomIngredientQuery] = useState<Record<string, string>>({});

  /**
   * Requests a live culinary Smart Substitution from Gemini using only items in the user's pantry.
   */
  const handleRequestLiveSwap = async (
    recipe: GeneratedRecipe,
    missingIngredient: string
  ): Promise<void> => {
    const cleanMissing = missingIngredient.trim();
    if (!cleanMissing) return;
    const swapKey = `${recipe.id}::${cleanMissing.toLowerCase()}`;
    setLoadingSwapKey(swapKey);

    logFunctionCall({
      functionName: 'RecipeResultsGrid.handleRequestLiveSwap',
      moduleName: 'RecipeResultsGrid',
      inputSummary: { recipeTitle: recipe.title, missingIngredient: cleanMissing },
      status: 'started',
    });

    try {
      const result = await fetchSmartSubstitution({
        missingIngredient: cleanMissing,
        recipeTitle: recipe.title,
        availableIngredients: pantryItems.map((p) => p.name),
        dietaryFilter,
        allergenNotes,
      });
      setCustomSwaps((prev) => ({ ...prev, [swapKey]: result }));
    } catch {
      // Inline fallback note if network error
    } finally {
      setLoadingSwapKey('');
    }
  };

  /**
   * Adds all missed ingredients from a recipe to the persistent 1-tap shopping list.
   */
  const handleOneTapShopping = async (recipe: GeneratedRecipe): Promise<void> => {
    if (recipe.missedIngredients.length === 0) return;
    await onAddMissedToShopping(recipe.title, recipe.missedIngredients);
    setAddedShoppingIds((prev) => ({ ...prev, [recipe.id]: true }));
  };

  if (errorMessage) {
    return (
      <section className="max-w-7xl mx-auto px-6 py-4">
        <div className="bg-red-50 border border-red-200 rounded-xl p-5 text-sm text-red-900">
          <p className="font-semibold mb-1">Recipe generation paused</p>
          <p className="text-red-800">{errorMessage}</p>
        </div>
      </section>
    );
  }

  if (isGenerating) {
    return (
      <section className="max-w-7xl mx-auto px-6 py-6">
        <div className="mb-4">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Ranking Zero-Waste Recipes by Spoilage Urgency...
          </h2>
          <p className="text-sm text-slate-500">
            Calculating macros, step timers, smart pantry substitutions, and scrap rescue tips.
          </p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 animate-pulse"
            >
              <div className="h-3 bg-slate-200 rounded w-1/2" />
              <div className="h-6 bg-slate-200 rounded w-5/6" />
              <div className="h-12 bg-slate-100 rounded" />
              <div className="h-28 bg-slate-100 rounded" />
              <div className="h-10 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (recipes.length === 0) {
    return null;
  }

  return (
    <section className="max-w-7xl mx-auto px-6 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            Expiry-Ranked Rescue Recipes
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Prioritized by soon-to-spoil ingredients rescued, with zero-trip substitutions for
            missing items.
          </p>
        </div>
        <p className="text-xs text-slate-500 font-mono-tabular">
          Showing {recipes.length} chef-structured recipes
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {recipes.map((recipe, index) => {
          const isSaved = savedTitles.has(recipe.title.toLowerCase());
          const shoppingAdded = Boolean(addedShoppingIds[recipe.id]);
          const rankLabel = String(index + 1).padStart(2, '0');

          return (
            <article
              key={recipe.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
            >
              <div>
                {/* Clean Editorial Kicker - Zero Pill Badges */}
                <p className="text-xs font-medium text-emerald-800 mb-1.5 font-mono-tabular">
                  {rankLabel}. Rescues {recipe.rescuedIngredients.length} pantry item
                  {recipe.rescuedIngredients.length === 1 ? '' : 's'} · Saves ~
                  {recipe.estimatedGramsSaved}g (${(recipe.estimatedCentsSaved / 100).toFixed(2)})
                </p>

                <h3 className="font-display text-lg font-bold text-slate-900 leading-snug mb-2">
                  {recipe.title}
                </h3>

                <p className="text-sm text-slate-600 leading-relaxed mb-3">{recipe.summary}</p>

                {/* Unboxed Metadata Row with Typographic Separators */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 font-mono-tabular pb-4 border-b border-slate-100">
                  <span>{recipe.readyInMinutes} min</span>
                  <span aria-hidden="true">·</span>
                  <span>{recipe.servings} servings</span>
                  <span aria-hidden="true">·</span>
                  <span>{recipe.macros.calories} kcal</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {recipe.macros.proteinGrams}g P / {recipe.macros.carbsGrams}g C /{' '}
                    {recipe.macros.fatGrams}g F
                  </span>
                </div>

                {/* Ingredients & Rescued Items */}
                <div className="py-4 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-800 mb-2">
                    Ingredients ({recipe.ingredients.length})
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-700 max-h-44 overflow-y-auto pr-1">
                    {recipe.ingredients.map((ing, i) => (
                      <li key={`${ing.name}_${i}`} className="flex items-start justify-between gap-2">
                        <span>
                          <span className="font-mono-tabular text-slate-500">{ing.amount}</span>{' '}
                          <span className="font-medium text-slate-900">{ing.name}</span>
                        </span>
                        <span
                          className={`shrink-0 font-mono-tabular ${
                            ing.isUrgentRescue
                              ? 'text-red-700 font-semibold'
                              : ing.inPantry
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {ing.isUrgentRescue
                            ? 'Urgent rescue'
                            : ing.inPantry
                              ? 'In pantry'
                              : 'Missing'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Smart Substitution ("Cook Without Shopping") */}
                <div className="py-4 border-b border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-800">
                      Cook Without Shopping · Smart Substitutions
                    </p>
                    {recipe.missedIngredients.length > 0 && (
                      <button
                        type="button"
                        disabled={shoppingAdded}
                        onClick={() => handleOneTapShopping(recipe)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-950 disabled:text-slate-400 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {shoppingAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Added to List
                          </>
                        ) : (
                          <>
                            <ShoppingCart className="w-3.5 h-3.5" />
                            1-Tap Shop ({recipe.missedIngredients.length})
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {recipe.missedIngredients.length === 0 ? (
                    <p className="text-xs text-emerald-800">
                      100% cookable right now from your current pantry and staples.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {recipe.missedIngredients.map((missed, mIdx) => {
                        const swapKey = `${recipe.id}::${missed.name.toLowerCase()}`;
                        const liveSwap = customSwaps[swapKey];
                        const isRefreshing = loadingSwapKey === swapKey;

                        return (
                          <div
                            key={`${missed.name}_${mIdx}`}
                            className="p-2.5 rounded-lg bg-slate-50 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-slate-900">
                                Missing: {missed.amount} {missed.name}
                              </span>
                              <button
                                type="button"
                                disabled={isRefreshing}
                                onClick={() => handleRequestLiveSwap(recipe, missed.name)}
                                className="inline-flex items-center gap-1 text-xs text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {isRefreshing ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3 h-3" />
                                )}
                                Deep Swap
                              </button>
                            </div>
                            {liveSwap ? (
                              <p className="text-slate-700 leading-relaxed">
                                <span className="font-semibold text-emerald-800">
                                  Use {liveSwap.bestSubstitute}:
                                </span>{' '}
                                {liveSwap.ratioInstruction} ({liveSwap.flavorImpact})
                              </p>
                            ) : (
                              <p className="text-slate-600 leading-relaxed">
                                Swap: {missed.smartSubstitute}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Custom Any-Ingredient Substitution Input */}
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="text"
                      value={customIngredientQuery[recipe.id] || ''}
                      onChange={(e) =>
                        setCustomIngredientQuery((prev) => ({
                          ...prev,
                          [recipe.id]: e.target.value,
                        }))
                      }
                      placeholder="Out of another item? Ask swap..."
                      className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
                    />
                    <button
                      type="button"
                      disabled={
                        !customIngredientQuery[recipe.id]?.trim() ||
                        loadingSwapKey ===
                          `${recipe.id}::${(customIngredientQuery[recipe.id] || '').trim().toLowerCase()}`
                      }
                      onClick={() => {
                        const q = (customIngredientQuery[recipe.id] || '').trim();
                        if (q) {
                          void handleRequestLiveSwap(recipe, q);
                        }
                      }}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Swap
                    </button>
                  </div>

                  {Object.entries(customSwaps)
                    .filter(([key]) => {
                      if (!key.startsWith(`${recipe.id}::`)) return false;
                      const ingName = key.split('::')[1];
                      return !recipe.missedIngredients.some(
                        (m) => m.name.toLowerCase() === ingName
                      );
                    })
                    .map(([key, swap]) => (
                      <div key={key} className="p-2.5 rounded-lg bg-emerald-50/70 text-xs text-slate-800">
                        <span className="font-semibold text-emerald-900">
                          Instead of {swap.missingIngredient}:
                        </span>{' '}
                        {swap.bestSubstitute} — {swap.ratioInstruction}
                      </div>
                    ))}
                </div>

                {/* Zero-Waste Chef Tip (Subtle Surface Contrast, No Thick Left Border) */}
                <div className="mt-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 mb-1">
                    <ChefHat className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>Zero-Waste Chef Tip</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {recipe.zeroWasteChefTip}
                  </p>
                </div>
              </div>

              {/* Card Action Footer */}
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartCooking(recipe)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  Hands-Free Cook ({recipe.steps.length} steps)
                </button>

                <button
                  type="button"
                  disabled={isSaved}
                  onClick={() => onBookmarkRecipe(recipe)}
                  aria-label="Bookmark recipe"
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:text-emerald-800 disabled:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSaved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                  {isSaved ? 'Saved' : 'Save'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

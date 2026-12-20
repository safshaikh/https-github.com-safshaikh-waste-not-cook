/**
 * Persistent 1-Tap Shopping List and Bookmarked Zero-Waste Recipes feature views,
 * enabling users to check off groceries, move purchased items to their pantry,
 * or relaunch saved recipes directly into Hands-Free Cooking Mode.
 */

import { useState, type FormEvent } from 'react';
import { ArrowRight, Play, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import type {
  GeneratedRecipe,
  SavedRecipeRecord,
  ShoppingItemRecord,
} from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';

interface ShoppingListViewProps {
  items: ShoppingItemRecord[];
  onAddShoppingItem: (name: string) => Promise<void>;
  onToggleItem: (item: ShoppingItemRecord) => Promise<void>;
  onDeleteItem: (shopId: string) => Promise<void>;
  onMoveCheckedToPantry: () => Promise<void>;
}

/**
 * Renders the persistent 1-Tap Shopping List with inline zero-trip culinary substitutes.
 */
export function ShoppingListSection({
  items,
  onAddShoppingItem,
  onToggleItem,
  onDeleteItem,
  onMoveCheckedToPantry,
}: ShoppingListViewProps) {
  const [newItemName, setNewItemName] = useState('');
  const checkedCount = items.filter((i) => i.checked).length;

  /**
   * Submits a new custom item to the persistent shopping list.
   */
  const handleAdd = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    logFunctionCall({
      functionName: 'ShoppingListSection.handleAdd',
      moduleName: 'ShoppingAndSavedSection',
      inputSummary: { name: newItemName.trim() },
      status: 'started',
    });
    await onAddShoppingItem(newItemName.trim());
    setNewItemName('');
  };

  return (
    <section className="max-w-7xl mx-auto px-6 py-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              1-Tap Shopping List &amp; Zero-Trip Swaps
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Missed recipe ingredients appear here alongside culinary substitutes if you prefer
              cooking without shopping.
            </p>
          </div>

          {checkedCount > 0 && (
            <button
              type="button"
              onClick={onMoveCheckedToPantry}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Move {checkedCount} Checked to Pantry
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <form onSubmit={handleAdd} className="flex items-center gap-3 py-4 border-b border-slate-100">
          <input
            type="text"
            value={newItemName}
            maxLength={100}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder="Add grocery item (e.g., Greek yogurt, fresh basil)..."
            className="flex-1 px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
          />
          <button
            type="submit"
            disabled={!newItemName.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add to List
          </button>
        </form>

        {items.length === 0 ? (
          <div className="py-12 text-center">
            <ShoppingCart className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900">Your shopping list is clear</p>
            <p className="text-xs text-slate-500 mt-1">
              Use 1-Tap Shop on any recipe card to save missed ingredients here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex items-start justify-between gap-4 hover:bg-slate-50/70 px-2 rounded-lg transition-colors"
              >
                <label className="flex items-start gap-3 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() => onToggleItem(item)}
                    className="mt-1 rounded border-slate-300 text-emerald-700 focus:ring-emerald-700"
                  />
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        item.checked ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {item.name}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.recipeTitle ? `For ${item.recipeTitle}` : 'Manual entry'}
                      {item.substituteHint ? ` · No-trip swap: ${item.substituteHint}` : ''}
                    </p>
                  </div>
                </label>

                <button
                  type="button"
                  aria-label={`Delete ${item.name}`}
                  onClick={() => onDeleteItem(item.id)}
                  className="p-1.5 text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

interface SavedRecipesSectionProps {
  savedRecipes: SavedRecipeRecord[];
  onCookSavedRecipe: (recipe: GeneratedRecipe) => void;
  onDeleteSavedRecipe: (recipeId: string) => Promise<void>;
}

/**
 * Converts a persisted SavedRecipeRecord back into a GeneratedRecipe structure
 * so it can launch directly into Hands-Free Cooking Mode with step timers.
 */
export function hydrateSavedRecipeForCooking(saved: SavedRecipeRecord): GeneratedRecipe {
  logFunctionCall({
    functionName: 'hydrateSavedRecipeForCooking',
    moduleName: 'ShoppingAndSavedSection',
    inputSummary: { recipeId: saved.id, title: saved.title },
    status: 'completed',
  });

  return {
    id: saved.id,
    title: saved.title,
    summary: saved.summary,
    readyInMinutes: saved.readyInMinutes,
    servings: saved.servings,
    macros: {
      calories: saved.caloriesPerServing,
      proteinGrams: saved.proteinGrams,
      carbsGrams: saved.carbsGrams,
      fatGrams: saved.fatGrams,
    },
    urgencyScore: saved.rescuedCount * 30,
    rescuedIngredients: [],
    missedIngredients: [],
    ingredients: saved.ingredientsList.map((line) => ({
      name: line,
      amount: '',
      inPantry: true,
      isUrgentRescue: false,
    })),
    steps: saved.stepsList.map((instruction, idx) => ({
      stepNumber: idx + 1,
      instruction,
      timerSeconds: saved.stepTimersSeconds[idx] || 0,
    })),
    zeroWasteChefTip: saved.zeroWasteTip,
    estimatedGramsSaved: saved.estimatedGramsSaved,
    estimatedCentsSaved: saved.estimatedCentsSaved,
  };
}

/**
 * Renders the user's persistent bookmarked Zero-Waste Recipes library.
 */
export function SavedRecipesSection({
  savedRecipes,
  onCookSavedRecipe,
  onDeleteSavedRecipe,
}: SavedRecipesSectionProps) {
  return (
    <section className="max-w-7xl mx-auto px-6 py-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="pb-5 border-b border-slate-200">
          <h2 className="font-display text-xl font-bold text-slate-900">
            Bookmarked Zero-Waste Recipes ({savedRecipes.length})
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Reopen any favorite rescue recipe with its full step timers and Zero-Waste Chef Tip.
          </p>
        </div>

        {savedRecipes.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No bookmarked recipes yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Click Save on any generated rescue recipe in the Kitchen view to store it here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-6">
            {savedRecipes.map((saved) => (
              <article
                key={saved.id}
                className="border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
              >
                <div>
                  <p className="text-xs text-emerald-800 font-mono-tabular mb-1">
                    Saves ~{saved.estimatedGramsSaved}g · $
                    {(saved.estimatedCentsSaved / 100).toFixed(2)}
                  </p>
                  <h3 className="font-display text-base font-bold text-slate-900 mb-1.5">
                    {saved.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed mb-3">{saved.summary}</p>
                  <p className="text-xs text-slate-500 font-mono-tabular pb-3 border-b border-slate-100">
                    {saved.readyInMinutes} min · {saved.servings} servings ·{' '}
                    {saved.caloriesPerServing} kcal · {saved.proteinGrams}g P
                  </p>
                  <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                    <span className="font-semibold text-slate-800">Chef Tip:</span>{' '}
                    {saved.zeroWasteTip}
                  </p>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onCookSavedRecipe(hydrateSavedRecipeForCooking(saved))}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Start Cooking ({saved.stepsList.length} steps)
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${saved.title}`}
                    onClick={() => onDeleteSavedRecipe(saved.id)}
                    className="p-2 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

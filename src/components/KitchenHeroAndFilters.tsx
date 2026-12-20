/**
 * Hero split-column workspace banner and dietary, allergen, and max-prep-time
 * filter controls driving the Gemini AI Zero-Waste Recipe Engine.
 */

import { useState } from 'react';
import { Camera, ChefHat, Loader2, Utensils } from 'lucide-react';
import { APP_CONFIG, DIETARY_FILTERS } from '../config/appConfig';
import type { DietaryFilter, PantryItemRecord } from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';

interface KitchenHeroAndFiltersProps {
  pantryItems: PantryItemRecord[];
  dietaryFilter: DietaryFilter;
  allergenNotes: string;
  maxPrepMinutes: number;
  isGenerating: boolean;
  isSignedIn: boolean;
  userDisplayName: string;
  onChangeFilters: (next: {
    dietaryFilter: DietaryFilter;
    allergenNotes: string;
    maxPrepMinutes: number;
  }) => void;
  onGenerateRecipes: () => void;
  onOpenScanner: () => void;
}

const PREP_TIME_OPTIONS = [15, 30, 45, 60, 90] as const;

const DIET_LABELS: Record<DietaryFilter, string> = {
  all: 'All Diets',
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  'gluten-free': 'Gluten-Free',
  'dairy-free': 'Dairy-Free',
  'high-protein': 'High-Protein',
};

/**
 * Renders the 2-column kitchen hero, urgent spoilage summary strip, and live recipe
 * generation filter controls.
 */
export function KitchenHeroAndFilters({
  pantryItems,
  dietaryFilter,
  allergenNotes,
  maxPrepMinutes,
  isGenerating,
  isSignedIn,
  userDisplayName,
  onChangeFilters,
  onGenerateRecipes,
  onOpenScanner,
}: KitchenHeroAndFiltersProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const urgentItems = pantryItems.filter(
    (item) => item.daysUntilExpiry <= APP_CONFIG.THRESHOLDS.URGENT_EXPIRY_DAYS
  );
  const atRiskCents = urgentItems.reduce((acc, item) => acc + item.estimatedCostCents, 0);
  const atRiskGrams = urgentItems.reduce((acc, item) => acc + item.estimatedGrams, 0);

  /**
   * Updates dietary preference filter and logs user selection.
   */
  const handleSelectDiet = (diet: DietaryFilter): void => {
    logFunctionCall({
      functionName: 'KitchenHeroAndFilters.handleSelectDiet',
      moduleName: 'KitchenHeroAndFilters',
      inputSummary: { diet },
      status: 'completed',
    });
    onChangeFilters({ dietaryFilter: diet, allergenNotes, maxPrepMinutes });
  };

  /**
   * Updates max prep minutes filter and logs user selection.
   */
  const handleSelectPrepTime = (minutes: number): void => {
    logFunctionCall({
      functionName: 'KitchenHeroAndFilters.handleSelectPrepTime',
      moduleName: 'KitchenHeroAndFilters',
      inputSummary: { minutes },
      status: 'completed',
    });
    onChangeFilters({ dietaryFilter, allergenNotes, maxPrepMinutes: minutes });
  };

  return (
    <section className="max-w-7xl mx-auto px-6 pt-8 pb-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Editorial Column */}
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-3">
              {isSignedIn
                ? `${userDisplayName}'s Cloud-Synced Zero-Waste Kitchen`
                : 'Local Session Active · Sign in with Google to sync across devices'}
            </p>
            <h1
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 mb-4 leading-tight max-w-2xl"
              style={{ textWrap: 'balance' } as Record<string, string>}
            >
              Rescue expiring ingredients before they hit the bin.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl mb-6">
              Scan your open fridge or grocery receipt, rank chef-tested recipes by spoilage
              urgency, swap missing ingredients without a grocery run, and track every gram saved.
            </p>
          </div>

          {/* Dietary, Max Prep Time & Allergen Controls */}
          <div className="space-y-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-2">
                Dietary Preference
              </label>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {DIETARY_FILTERS.map((diet) => (
                  <button
                    key={diet}
                    type="button"
                    onClick={() => handleSelectDiet(diet)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      dietaryFilter === diet
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {DIET_LABELS[diet]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-2">
                  Max Prep &amp; Cook Time
                </label>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {PREP_TIME_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => handleSelectPrepTime(mins)}
                      className={`flex-1 px-2.5 py-1.5 text-xs font-medium font-mono-tabular rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        maxPrepMinutes === mins
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="allergen-input"
                  className="block text-xs font-medium text-slate-600 mb-2"
                >
                  Allergens to Exclude
                </label>
                <input
                  id="allergen-input"
                  type="text"
                  value={allergenNotes}
                  maxLength={APP_CONFIG.VALIDATION_LIMITS.ALLERGEN_NOTES_MAX_LEN}
                  onChange={(e) =>
                    onChangeFilters({
                      dietaryFilter,
                      allergenNotes: e.target.value,
                      maxPrepMinutes,
                    })
                  }
                  placeholder="e.g., peanuts, shellfish, sesame"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isGenerating || pantryItems.length === 0}
                onClick={onGenerateRecipes}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Crafting Rescue Recipes...
                  </>
                ) : (
                  <>
                    <ChefHat className="w-4 h-4" />
                    Generate Rescue Recipes ({pantryItems.length})
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenScanner}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4 text-slate-700" />
                Scan Fridge or Receipt
              </button>
            </div>
          </div>
        </div>

        {/* Right Visual Media Column */}
        <div className="lg:col-span-5 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 min-h-[320px] flex flex-col justify-end">
          {!heroImgFailed ? (
            <img
              src={APP_CONFIG.ASSETS.HERO_KITCHEN}
              alt="Fresh heirloom tomatoes, leafy greens, garlic, citrus, herbs, and crusty bread ready for zero-waste cooking"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-emerald-950 flex items-center justify-center">
              <Utensils className="w-12 h-12 text-emerald-300/60" />
            </div>
          )}
          <div className="relative z-10 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-6 text-white">
            <p className="text-xs text-slate-200 mb-1">
              Use-It-First Urgency Snapshot · {pantryItems.length} pantry items tracked
            </p>
            <p className="font-display text-lg font-semibold leading-snug">
              {urgentItems.length > 0
                ? `${urgentItems.length} ingredient${urgentItems.length === 1 ? '' : 's'} expiring within 48 hours`
                : 'All tracked ingredients have 3+ days of freshness'}
            </p>
            <p className="text-xs text-slate-200 mt-1.5 font-mono-tabular">
              At-risk weight: {atRiskGrams}g · Est. rescue value: ${(atRiskCents / 100).toFixed(2)}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

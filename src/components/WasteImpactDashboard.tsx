/**
 * Food & Money Saved Impact Dashboard quantifying grams rescued from landfill,
 * dollars saved, meals cooked, CO2e avoided, and a tabular history ledger of rescued meals.
 */

import { useState } from 'react';
import { Soup } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type {
  PantryItemRecord,
  RescueLogRecord,
  UserKitchenSettings,
} from '../types/kitchen';

interface WasteImpactDashboardProps {
  settings: UserKitchenSettings;
  rescueLogs: RescueLogRecord[];
  pantryItems: PantryItemRecord[];
  onSwitchToKitchen: () => void;
}

/**
 * Renders the Food & Money Saved Dashboard with quantitative tabular metrics and
 * the Zero-Waste Scrap Rescue guide.
 */
export function WasteImpactDashboard({
  settings,
  rescueLogs,
  pantryItems,
  onSwitchToKitchen,
}: WasteImpactDashboardProps) {
  const [brothImgFailed, setBrothImgFailed] = useState(false);

  const totalGrams = settings.totalGramsSaved;
  const totalDollars = (settings.totalCentsSaved / 100).toFixed(2);
  const co2GramsPrevented = Math.round(totalGrams * 2.5);
  const weeklyGoalGrams = 2500;
  const weeklyProgressPct = Math.min(100, Math.round((totalGrams / weeklyGoalGrams) * 100));

  const urgentPantryItems = pantryItems.filter(
    (p) => p.daysUntilExpiry <= APP_CONFIG.THRESHOLDS.URGENT_EXPIRY_DAYS
  );
  const potentialNextCents = urgentPantryItems.reduce((sum, p) => sum + p.estimatedCostCents, 0);
  const potentialNextGrams = urgentPantryItems.reduce((sum, p) => sum + p.estimatedGrams, 0);

  return (
    <section className="max-w-7xl mx-auto px-6 py-6 space-y-6">
      {/* 4-Column Quantitative KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Total Food Rescued</p>
          <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-1">
            {totalGrams >= 1000 ? `${(totalGrams / 1000).toFixed(2)} kg` : `${totalGrams} g`}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
            {weeklyProgressPct}% of 2.5 kg weekly target
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Estimated Grocery Money Saved</p>
          <p className="text-3xl font-bold text-emerald-800 font-mono-tabular mt-1">
            ${totalDollars}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Calculated from rescued expiring items
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Zero-Waste Meals Cooked</p>
          <p className="text-3xl font-bold text-slate-900 font-mono-tabular mt-1">
            {settings.mealsCookedCount}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
            ~{(co2GramsPrevented / 1000).toFixed(2)} kg CO₂e landfill impact avoided
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500">Ready to Rescue Right Now</p>
          <p className="text-3xl font-bold text-amber-700 font-mono-tabular mt-1">
            ${(potentialNextCents / 100).toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-tabular">
            {potentialNextGrams}g across {urgentPantryItems.length} urgent item
            {urgentPantryItems.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* 2-Column Ledger & Scrap Rescue Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Cooked Meal Rescue Ledger
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Recorded automatically whenever you complete a dish in Hands-Free Cooking Mode.
              </p>
            </div>
            <button
              type="button"
              onClick={onSwitchToKitchen}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cook Another Rescue Meal
            </button>
          </div>

          {rescueLogs.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-900">No rescued meals logged yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Generate a recipe in Kitchen and complete Hands-Free Cooking Mode to record your
                first rescue.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-4">Recipe Cooked</th>
                    <th className="py-2.5 px-4">Rescued Summary</th>
                    <th className="py-2.5 px-4 text-right">Food Saved</th>
                    <th className="py-2.5 pl-4 text-right">Money Saved</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {rescueLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-4 font-medium text-slate-900">{log.recipeTitle}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{log.rescuedSummary}</td>
                      <td className="py-3 px-4 text-right text-xs font-mono-tabular text-slate-800">
                        {log.gramsSaved}g
                      </td>
                      <td className="py-3 pl-4 text-right text-xs font-mono-tabular text-emerald-800 font-semibold">
                        ${(log.centsSaved / 100).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Scrap Rescue Culinary Reference Card */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
          <div className="relative h-48 bg-slate-900">
            {!brothImgFailed ? (
              <img
                src={APP_CONFIG.ASSETS.SCRAP_BROTH}
                alt="Golden roasted vegetable and herb-stem broth in a stoneware bowl"
                referrerPolicy="no-referrer"
                onError={() => setBrothImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-800 to-emerald-950 flex items-center justify-center">
                <Soup className="w-10 h-10 text-emerald-300/60" />
              </div>
            )}
          </div>
          <div className="p-6 flex-1 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-emerald-800 mb-1">
                Zero-Waste Scrap Protocol
              </p>
              <h3 className="font-display text-base font-bold text-slate-900 mb-2">
                Freezer Scrap Bag &amp; 30-Minute Golden Broth
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Keep a sealed freezer bag for onion skins, garlic ends, carrot tops, mushroom stems,
                herb stalks, and Parmesan rinds. Once full, cover with water and simmer 30 minutes
                for rich culinary stock worth $4.50 per quart.
              </p>
            </div>
            <p className="text-xs text-slate-400 mt-4 pt-3 border-t border-slate-100 font-mono-tabular">
              Every generated recipe includes a custom Zero-Waste Chef Tip
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

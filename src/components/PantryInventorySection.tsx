/**
 * Persistent Pantry Inventory & "Use-It-First" Spoilage Countdown table allowing
 * manual entry, search/category filtering, inline expiry adjustments, and removal.
 */

import { useState, type FormEvent } from 'react';
import { AlertCircle, Camera, Clock, Plus, Search, Trash2 } from 'lucide-react';
import { APP_CONFIG, PANTRY_CATEGORIES } from '../config/appConfig';
import type { PantryCategory, PantryItemRecord } from '../types/kitchen';
import { logFunctionCall } from '../utils/structuredLogger';

interface PantryInventorySectionProps {
  pantryItems: PantryItemRecord[];
  onAddManualItem: (item: {
    name: string;
    quantityLabel: string;
    category: PantryCategory;
    daysUntilExpiry: number;
    estimatedGrams: number;
    estimatedCostCents: number;
  }) => Promise<void>;
  onAdjustExpiry: (item: PantryItemRecord, newDays: number) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onOpenScanner: () => void;
}

/**
 * Formats an expiry day count into an accessible text + semantic color state
 * without relying on hue alone or pill badges.
 */
export function describeExpiryUrgency(days: number): {
  label: string;
  textClass: string;
  isUrgent: boolean;
} {
  if (days <= 0) {
    return {
      label: days === 0 ? 'Expires today · Rescue now' : `${Math.abs(days)}d overdue · Check first`,
      textClass: 'text-red-700 font-semibold',
      isUrgent: true,
    };
  }
  if (days <= APP_CONFIG.THRESHOLDS.URGENT_EXPIRY_DAYS) {
    return {
      label: `${days}d left · Urgent`,
      textClass: 'text-red-700 font-semibold',
      isUrgent: true,
    };
  }
  if (days <= APP_CONFIG.THRESHOLDS.SOON_EXPIRY_DAYS) {
    return {
      label: `${days}d left · Use soon`,
      textClass: 'text-amber-700 font-medium',
      isUrgent: false,
    };
  }
  return {
    label: `${days}d left · Fresh`,
    textClass: 'text-emerald-700',
    isUrgent: false,
  };
}

/**
 * Renders the pantry management section ordered by spoilage urgency.
 */
export function PantryInventorySection({
  pantryItems,
  onAddManualItem,
  onAdjustExpiry,
  onDeleteItem,
  onOpenScanner,
}: PantryInventorySectionProps) {
  const [name, setName] = useState('');
  const [quantityLabel, setQuantityLabel] = useState('250g');
  const [category, setCategory] = useState<PantryCategory>('produce');
  const [daysUntilExpiry, setDaysUntilExpiry] = useState(2);
  const [estimatedGrams, setEstimatedGrams] = useState(250);
  const [estimatedDollars, setEstimatedDollars] = useState('3.50');
  const [searchTerm, setSearchTerm] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | 'urgent'>('all');
  const [isAdding, setIsAdding] = useState(false);

  const sortedItems = [...pantryItems]
    .sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry)
    .filter((item) => {
      if (
        urgencyFilter === 'urgent' &&
        item.daysUntilExpiry > APP_CONFIG.THRESHOLDS.URGENT_EXPIRY_DAYS
      ) {
        return false;
      }
      if (!searchTerm.trim()) return true;
      return (
        item.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
        item.category.toLowerCase().includes(searchTerm.trim().toLowerCase())
      );
    });

  /**
   * Validates and submits a manually typed pantry ingredient.
   */
  const handleAddSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    logFunctionCall({
      functionName: 'PantryInventorySection.handleAddSubmit',
      moduleName: 'PantryInventorySection',
      inputSummary: { name: cleanName, category, daysUntilExpiry },
      status: 'started',
    });

    setIsAdding(true);
    try {
      const parsedDollars = Number.parseFloat(estimatedDollars);
      const costCents = Number.isFinite(parsedDollars)
        ? Math.max(0, Math.round(parsedDollars * 100))
        : 250;
      await onAddManualItem({
        name: cleanName,
        quantityLabel: quantityLabel.trim() || '1 unit',
        category,
        daysUntilExpiry,
        estimatedGrams,
        estimatedCostCents: costCents,
      });
      setName('');
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-6 py-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Pantry &amp; Spoilage Countdown
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Ordered automatically by Use-It-First urgency so expiring items get cooked first.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setUrgencyFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  urgencyFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({pantryItems.length})
              </button>
              <button
                type="button"
                onClick={() => setUrgencyFilter('urgent')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  urgencyFilter === 'urgent'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Expiring ≤ 2d
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Camera / Receipt Scan
            </button>
          </div>
        </div>

        {/* Quick Add Ingredient Form */}
        <form
          onSubmit={handleAddSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 py-4 border-b border-slate-100 items-end"
        >
          <div className="lg:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Ingredient</label>
            <input
              type="text"
              required
              maxLength={APP_CONFIG.VALIDATION_LIMITS.ITEM_NAME_MAX_LEN}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., baby spinach, cooked rice"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Quantity</label>
            <input
              type="text"
              maxLength={APP_CONFIG.VALIDATION_LIMITS.QUANTITY_LABEL_MAX_LEN}
              value={quantityLabel}
              onChange={(e) => setQuantityLabel(e.target.value)}
              placeholder="250g / 1 bunch"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PantryCategory)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-700"
            >
              {PANTRY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.charAt(0).toUpperCase() + cat.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">Days Left</label>
            <input
              type="number"
              min={-7}
              max={365}
              value={daysUntilExpiry}
              onChange={(e) => setDaysUntilExpiry(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="lg:col-span-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">Grams</label>
            <input
              type="number"
              min={10}
              max={10000}
              value={estimatedGrams}
              onChange={(e) => setEstimatedGrams(Number(e.target.value))}
              className="w-full px-2.5 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="lg:col-span-1">
            <label className="block text-xs font-medium text-slate-600 mb-1">Est. $</label>
            <input
              type="number"
              step="0.25"
              min={0}
              max={500}
              value={estimatedDollars}
              onChange={(e) => setEstimatedDollars(e.target.value)}
              className="w-full px-2.5 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-700"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={isAdding || !name.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Item
            </button>
          </div>
        </form>

        {/* Search Filter */}
        <div className="py-3 flex items-center justify-between gap-4">
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter pantry ingredients..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-700"
            />
          </div>
          <p className="text-xs text-slate-500">
            Assumed staples: {APP_CONFIG.PANTRY_STAPLES.join(' · ')}
          </p>
        </div>

        {/* High-Density Pantry Data Table */}
        {sortedItems.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-900 mb-1">
              No matching ingredients in your pantry
            </p>
            <p className="text-xs text-slate-500 mb-4">
              Add an ingredient above or scan your open refrigerator or grocery receipt.
            </p>
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Scan Fridge Now
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pr-4">Ingredient</th>
                  <th className="py-2.5 px-4">Category &amp; Source</th>
                  <th className="py-2.5 px-4">Spoilage Status</th>
                  <th className="py-2.5 px-4 text-right">Weight</th>
                  <th className="py-2.5 px-4 text-right">Est. Value</th>
                  <th className="py-2.5 pl-4 text-right">Adjust / Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {sortedItems.map((item) => {
                  const urgency = describeExpiryUrgency(item.daysUntilExpiry);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 pr-4">
                        <span className="font-medium text-slate-900">{item.name}</span>
                        <span className="text-slate-400 mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-slate-500 font-mono-tabular">
                          {item.quantityLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500">
                        <span>{item.category}</span>
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span>{item.source}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <span className={`inline-flex items-center gap-1.5 ${urgency.textClass}`}>
                          {urgency.isUrgent ? (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="font-mono-tabular">{urgency.label}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs font-mono-tabular text-slate-700">
                        {item.estimatedGrams}g
                      </td>
                      <td className="py-2.5 px-4 text-right text-xs font-mono-tabular text-slate-700">
                        ${(item.estimatedCostCents / 100).toFixed(2)}
                      </td>
                      <td className="py-2.5 pl-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAdjustExpiry(item, item.daysUntilExpiry - 1)}
                            className="px-2 py-1 text-xs font-mono-tabular text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                          >
                            -1d
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustExpiry(item, item.daysUntilExpiry + 1)}
                            className="px-2 py-1 text-xs font-mono-tabular text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                          >
                            +1d
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${item.name}`}
                            onClick={() => onDeleteItem(item.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

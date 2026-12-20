/**
 * Strict 3-zone Top Bar navigation header for Waste-Not Cook providing single-line
 * brand wordmark, 5 clean text workspace navigation links, and 1 primary Google auth action.
 */

import type { User } from 'firebase/auth';
import { logFunctionCall } from '../utils/structuredLogger';

export type WorkspaceSection = 'kitchen' | 'pantry' | 'shopping' | 'saved' | 'impact';

interface TopNavHeaderProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: { id: WorkspaceSection; label: string }[] = [
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'pantry', label: 'Pantry' },
  { id: 'shopping', label: 'Shopping' },
  { id: 'saved', label: 'Saved' },
  { id: 'impact', label: 'Impact' },
];

/**
 * Renders the single-row 3-zone application header complying with the Top Bar Contract.
 */
export function TopNavHeader({
  activeSection,
  onSelectSection,
  user,
  authLoading,
  onSignIn,
  onSignOut,
}: TopNavHeaderProps) {
  /**
   * Handles top navigation link clicks and logs section transitions.
   */
  const handleNavClick = (section: WorkspaceSection): void => {
    logFunctionCall({
      functionName: 'TopNavHeader.handleNavClick',
      moduleName: 'TopNavHeader',
      inputSummary: { section },
      status: 'completed',
    });
    onSelectSection(section);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#kitchen"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick('kitchen');
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-700"
        >
          Waste-Not Cook
        </a>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav aria-label="Primary" className="flex items-center gap-6 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`text-sm font-medium py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-emerald-700 text-slate-900'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={onSignIn}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authLoading ? 'Connecting...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

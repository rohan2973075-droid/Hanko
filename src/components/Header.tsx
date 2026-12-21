import { useState } from 'react';
import { Menu, SlidersHorizontal, X } from 'lucide-react';

export type ActiveTab =
  | 'overview'
  | 'review'
  | 'history'
  | 'eval'
  | 'action';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenSettings: () => void;
  commentCount: number;
  historyCount: number;
}

export function Header({
  activeTab,
  onTabChange,
  onOpenSettings,
  commentCount,
  historyCount,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'review', label: 'New Review' },
    {
      id: 'history',
      label: historyCount > 0 ? `Review History (${historyCount})` : 'Review History',
    },
    {
      id: 'eval',
      label: commentCount > 0 ? `Evaluations (${commentCount})` : 'Evaluations',
    },
    { id: 'action', label: 'GitHub Action' },
  ];

  const handleSelect = (tab: ActiveTab) => {
    onTabChange(tab);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0b0b0c]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="cursor-pointer whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-[#f4f4f6] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d93829]"
        >
          Hanko
        </button>

        {/* Zone 2: Desktop single-line navigation tabs */}
        <nav
          aria-label="Primary sections"
          className="hidden items-center gap-6 lg:flex"
        >
          {navItems.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelect(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative cursor-pointer whitespace-nowrap shrink-0 py-1 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d93829] ${
                  active
                    ? 'text-[#f4f4f6]'
                    : 'text-[#8e8e98] hover:text-[#d8d8de]'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-[#d93829]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Settings + Mobile menu toggle */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-white/[0.12] bg-[#141418] text-sm font-medium text-[#e4e4e8] transition-colors hover:border-white/[0.22] hover:bg-[#1b1b21] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d93829] sm:h-auto sm:w-auto sm:px-4 sm:py-1.5"
            aria-label="Open review settings"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-white/[0.12] bg-[#141418] text-[#e4e4e8] transition-colors hover:border-white/[0.22] hover:bg-[#1b1b21] focus-visible:outline-2 focus-visible:outline-[#d93829] lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible tablet/mobile navigation menu */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile sections"
          className="border-t border-white/[0.08] bg-[#101014] px-4 py-2 lg:hidden"
        >
          <ul className="space-y-1">
            {navItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <li key={tab.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(tab.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex w-full cursor-pointer items-center rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#d93829]/15 text-white'
                        : 'text-[#a2a2ae] hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}

import React from 'react';
import { Clapperboard } from 'lucide-react';

export type WorkspaceTab = 'watch' | 'studio' | 'monetization' | 'payouts';

interface TopNavProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onNewDrama: () => void;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'watch', label: 'Watch Feed' },
  { id: 'studio', label: 'AI Studio' },
  { id: 'monetization', label: 'Monetization' },
  { id: 'payouts', label: 'Stripe Payouts' },
];

export const TopNav: React.FC<TopNavProps> = ({
  activeTab,
  onSelectTab,
  onNewDrama,
}) => {
  return (
    <header className="border-b border-white/[0.08] bg-[#090A0D]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:gap-8 lg:px-8">
        <button
          type="button"
          onClick={() => onSelectTab('watch')}
          className="font-display flex items-center gap-2 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93C]"
        >
          <Clapperboard className="h-5 w-5 text-[#E5A93C]" aria-hidden="true" />
          <span>ReelMint</span>
        </button>

        <nav
          aria-label="Primary workspace navigation"
          className="order-3 flex w-full items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 sm:order-2 sm:w-auto sm:justify-start sm:border-t-0 sm:pt-0 lg:gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative min-h-[40px] px-1 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C] ${
                  active
                    ? 'text-white'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E5A93C]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="order-2 flex items-center shrink-0 sm:order-3">
          <button
            type="button"
            onClick={onNewDrama}
            className="min-h-[40px] rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#090A0D] whitespace-nowrap shrink-0 transition-colors duration-150 hover:bg-[#EEB955] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
          >
            New Drama
          </button>
        </div>
      </div>
    </header>
  );
};

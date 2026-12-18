import React from 'react';
import { NavLink, useLocation } from 'react-router';
import { BookOpen, Clock, Compass, Home, Menu } from 'lucide-react';
import { triggerHaptic } from '../../platform';

export interface BottomNavProps {
  hapticsEnabled?: boolean;
}

const PRIMARY_ROUTES = [
  {
    to: '/',
    label: 'الرئيسية',
    Icon: Home,
    match: (path: string) => path === '/' || path === '/now',
  },
  {
    to: '/quran',
    label: 'المصحف',
    Icon: BookOpen,
    match: (path: string) => path.startsWith('/quran') || path.startsWith('/read'),
  },
  {
    to: '/prayer',
    label: 'المواقيت',
    Icon: Clock,
    match: (path: string) => path.startsWith('/prayer'),
  },
  {
    to: '/azkar',
    label: 'الأذكار',
    Icon: Compass,
    match: (path: string) => path.startsWith('/azkar'),
  },
  {
    to: '/more',
    label: 'المزيد',
    Icon: Menu,
    match: (path: string) =>
      path.startsWith('/more') ||
      path.startsWith('/settings') ||
      path.startsWith('/tasbeeh') ||
      path.startsWith('/about') ||
      path.startsWith('/studio') ||
      path.startsWith('/owner'),
  },
] as const;

export const BottomNav: React.FC<BottomNavProps> = ({ hapticsEnabled = true }) => {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--glass)] backdrop-blur-md border-t border-[var(--line)] pb-safe"
    >
      <div className="max-w-xl mx-auto grid grid-cols-5 items-center h-16 px-1">
        {PRIMARY_ROUTES.map(({ to, label, Icon, match }) => {
          const isActive = match(pathname);
          return (
            <NavLink
              key={to}
              to={to}
              onClick={() => triggerHaptic('light', hapticsEnabled)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-sm transition-colors duration-150 select-none ${
                isActive
                  ? 'text-[var(--primary)] font-semibold'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)] font-medium'
              }`}
            >
              <span
                className={`w-10 h-7 rounded-full flex items-center justify-center transition-colors duration-150 ${
                  isActive ? 'bg-[var(--primary-tint)]' : ''
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.2 : 1.75} />
              </span>
              <span className="text-xs leading-none whitespace-nowrap">{label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

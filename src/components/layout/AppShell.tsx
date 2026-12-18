import React from 'react';
import { WifiOff } from 'lucide-react';
import type { AppMakerConfig, Recitation, ReciterProfile, UserProfile } from '../../types';
import { ToastContainer } from '../../design/ui';
import { BottomNav } from './BottomNav';
import { SideRail } from './SideRail';
import { MiniPlayer } from './MiniPlayer';
import { AdhanControlBar } from '../AdhanControlBar';

export interface AppShellProps {
  children: React.ReactNode;
  isOffline: boolean;
  reciterProfile: ReciterProfile;
  user: UserProfile | null;
  makerConfig: AppMakerConfig;
  hapticsEnabled: boolean;
  currentRecitation: Recitation | null;
  isPlaying: boolean;
  durationSec: number;
  onOpenAuth: () => void;
  onOpenLogout: () => void;
  onTogglePlayPause: () => void;
  onNextSurah: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  isOffline,
  reciterProfile,
  user,
  makerConfig,
  hapticsEnabled,
  currentRecitation,
  isPlaying,
  durationSec,
  onOpenAuth,
  onOpenLogout,
  onTogglePlayPause,
  onNextSurah,
}) => {
  return (
    <div dir="rtl" className="min-h-dvh bg-[var(--canvas)] text-[var(--ink)]">
      <SideRail
        reciterProfile={reciterProfile}
        user={user}
        makerConfig={makerConfig}
        hapticsEnabled={hapticsEnabled}
        onOpenAuth={onOpenAuth}
        onOpenLogout={onOpenLogout}
      />

      {isOffline && (
        <div className="lg:ps-64 pt-safe bg-[var(--warning-tint)] border-b border-[var(--line)]">
          <div className="px-4 py-2 text-center text-xs font-medium text-[var(--warning)] flex items-center justify-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>أنت تتصفح الآن دون اتصال — المصحف والأذكار والمواقيت متاحة بالكامل</span>
          </div>
        </div>
      )}

      <main className="lg:ps-64 min-h-dvh pb-[calc(var(--bottom-chrome)+var(--miniplayer-height)+env(safe-area-inset-bottom,0px)+1.5rem)] lg:pb-[calc(var(--miniplayer-height)+1.5rem)]">
        {children}
      </main>

      <MiniPlayer
        currentRecitation={currentRecitation}
        reciterProfile={reciterProfile}
        isPlaying={isPlaying}
        durationSec={durationSec}
        onTogglePlayPause={onTogglePlayPause}
        onNextSurah={onNextSurah}
      />

      <BottomNav hapticsEnabled={hapticsEnabled} />
      <AdhanControlBar />
      <ToastContainer />
    </div>
  );
};

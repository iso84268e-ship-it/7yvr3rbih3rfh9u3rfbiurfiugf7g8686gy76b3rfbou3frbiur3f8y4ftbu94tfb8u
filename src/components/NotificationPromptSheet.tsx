import React, { useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { Button, Sheet } from '../design/ui';
import { planRollingNotifications } from '../services/notificationPlanner';
import { loadStoredPrayerPrefs } from '../services/prayerTimes';
import type { SettingsState } from '../types';

export interface NotificationPromptSheetProps {
  open: boolean;
  onUpdateSettings: (partial: Partial<SettingsState>) => void;
  onDismiss: (cooldownDays?: number) => void;
  onFeedback?: (message: string, tone: 'success' | 'warning' | 'info') => void;
}

export const NotificationPromptSheet: React.FC<NotificationPromptSheetProps> = ({
  open,
  onUpdateSettings,
  onDismiss,
  onFeedback,
}) => {
  const [busy, setBusy] = useState(false);
  const [granted, setGranted] = useState(false);

  const handleAllow = async () => {
    setBusy(true);
    try {
      const prefs = loadStoredPrayerPrefs();
      const result = await planRollingNotifications({
        enabledPrayers: prefs.enabledPrayers,
        azkarMorning: true,
        azkarEvening: true,
      });
      if (result.granted) {
        setGranted(true);
        onUpdateSettings({
          notifAdhan: true,
          notifAzkarMorning: true,
          notifAzkarEvening: true,
        });
        onFeedback?.(result.message, 'success');
        window.setTimeout(() => onDismiss(0), 650);
      } else {
        onFeedback?.(result.message, 'warning');
        onDismiss(3);
      }
    } catch {
      onFeedback?.('تعذر طلب إذن الإشعارات حاليًا.', 'warning');
      onDismiss(3);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={() => onDismiss(3)}
      title="تفعيل الإشعارات والتنبيهات"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => onDismiss(3)} disabled={busy}>
            ليس الآن
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={busy}
            icon={granted ? <Check className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            onClick={handleAllow}
          >
            {granted ? 'تم التفعيل' : 'السماح بالإشعارات'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center text-center space-y-3 py-2">
        <div className="w-14 h-14 rounded-md bg-[var(--primary-tint)] text-[var(--primary)] border border-[var(--line-strong)] flex items-center justify-center">
          <Bell className="w-7 h-7" />
        </div>
        <div className="space-y-2 max-w-sm">
          <p className="text-sm text-[var(--ink)] font-semibold leading-relaxed">
            هل تسمح بإرسال تنبيهات مواقيت الصلاة وأذكار الصباح والمساء والتلاوات الجديدة؟
          </p>
          <p className="text-xs text-[var(--ink-2)] leading-relaxed">
            على الهاتف تعمل التنبيهات محليًا حتى في الخلفية، وفي المتصفح تعمل عند بقاء الصفحة مفتوحة. يمكنك إيقافها أو تعديلها في أي وقت من الإعدادات.
          </p>
        </div>
      </div>
    </Sheet>
  );
};

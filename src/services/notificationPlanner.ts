import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  getPrayerTimes,
  getResolvedCityFromPrefs,
  loadStoredPrayerPrefs,
  type PrayerNameKey,
} from './prayerTimes';

const INBOX_STORAGE_KEY = 'fareed_notif_inbox_v3';
const ANDROID_CHANNEL_ID = 'sakina_prayer_v1';

export interface NotificationInboxItem {
  id: string;
  title: string;
  body: string;
  createdAt: number;
  read: boolean;
}

export interface NotificationPlanSummary {
  granted: boolean;
  scheduledCount: number;
  daysCovered: number;
  mode: 'native-local' | 'web-notification' | 'unavailable';
  exactAlarmHint?: string;
  message: string;
}

export function loadNotificationInbox(): NotificationInboxItem[] {
  try {
    const raw = localStorage.getItem(INBOX_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as NotificationInboxItem[]) : [];
  } catch {
    return [];
  }
}

export function pushInboxNotification(title: string, body: string): NotificationInboxItem[] {
  const current = loadNotificationInbox();
  const item: NotificationInboxItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    body,
    createdAt: Date.now(),
    read: false,
  };
  const next = [item, ...current].slice(0, 25);
  try {
    localStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function markInboxAllRead(): NotificationInboxItem[] {
  const next = loadNotificationInbox().map((i) => ({ ...i, read: true }));
  try {
    localStorage.setItem(INBOX_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

const PRAYER_LABELS: Record<Exclude<PrayerNameKey, 'sunrise'>, string> = {
  fajr: 'أذان الفجر',
  dhuhr: 'أذان الظهر',
  asr: 'أذان العصر',
  maghrib: 'أذان المغرب',
  isha: 'أذان العشاء',
};

export type NotificationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') return 'granted';
      if (perm.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }
  return 'unsupported';
}

/**
 * Deterministic 7-day notification planner.
 * Native Capacitor: ensures Android notification channel, requests permissions cleanly,
 * clears stale schedules, and schedules up to 7 rolling days of calculated prayer times + Azkar.
 * Web browser: requests Notification API permission and reports browser limitations honestly.
 */
export async function planRollingNotifications(options: {
  enabledPrayers: Record<string, boolean>;
  azkarMorning: boolean;
  azkarEvening: boolean;
  days?: number;
}): Promise<NotificationPlanSummary> {
  const days = Math.min(7, Math.max(1, options.days ?? 7));

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display !== 'granted') {
        return {
          granted: false,
          scheduledCount: 0,
          daysCovered: 0,
          mode: 'native-local',
          message: 'تم رفض إذن الإشعارات. يمكنك تفعيله من إعدادات التطبيق في نظام الجهاز.',
        };
      }

      if (Capacitor.getPlatform() === 'android') {
        await LocalNotifications.createChannel({
          id: ANDROID_CHANNEL_ID,
          name: 'مواقيت الصلاة والأذكار',
          description: 'تنبيهات الأذان وأذكار الصباح والمساء',
          importance: 4,
          visibility: 1,
          vibration: true,
        }).catch(() => {});
      }

      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({ notifications: pending.notifications });
      }

      const prefs = loadStoredPrayerPrefs();
      const city = getResolvedCityFromPrefs(prefs);
      const lat = prefs.customCoords ? prefs.customCoords.lat : city.latitude;
      const lng = prefs.customCoords ? prefs.customCoords.lng : city.longitude;
      const tz = prefs.customCoords ? prefs.customCoords.timeZone : city.timeZone;

      const now = Date.now();
      const notifications: Array<{
        id: number;
        title: string;
        body: string;
        channelId: string;
        schedule: { at: Date; allowWhileIdle?: boolean };
      }> = [];

      const prayerKeys = Object.keys(PRAYER_LABELS) as Array<keyof typeof PRAYER_LABELS>;

      for (let dayOffset = 0; dayOffset < days; dayOffset++) {
        const targetDate = new Date(now + dayOffset * 86_400_000);
        const pt = getPrayerTimes(
          lat,
          lng,
          prefs.method || city.method,
          tz,
          prefs.madhab,
          prefs.offsets,
          'arabic',
          targetDate
        );

        prayerKeys.forEach((key, slotIdx) => {
          if (!options.enabledPrayers[key]) return;
          const ts = pt.timestamps[key];
          if (ts > now + 5_000) {
            notifications.push({
              id: 1000 + dayOffset * 10 + slotIdx,
              title: `حان وقت ${PRAYER_LABELS[key]}`,
              body: `${city.name} · حيّ على الصلاة`,
              channelId: ANDROID_CHANNEL_ID,
              schedule: { at: new Date(ts), allowWhileIdle: true },
            });
          }
        });

        if (options.azkarMorning) {
          const m = new Date(targetDate);
          m.setHours(6, 30, 0, 0);
          if (m.getTime() > now + 5_000) {
            notifications.push({
              id: 1000 + dayOffset * 10 + 7,
              title: 'أذكار الصباح',
              body: 'أصبحنا وأصبح الملك لله — حصّن يومك بالأذكار',
              channelId: ANDROID_CHANNEL_ID,
              schedule: { at: m, allowWhileIdle: true },
            });
          }
        }

        if (options.azkarEvening) {
          const e = new Date(targetDate);
          e.setHours(17, 15, 0, 0);
          if (e.getTime() > now + 5_000) {
            notifications.push({
              id: 1000 + dayOffset * 10 + 8,
              title: 'أذكار المساء',
              body: 'أمسينا وأمسى الملك لله — طمئن قلبك بذكر الله',
              channelId: ANDROID_CHANNEL_ID,
              schedule: { at: e, allowWhileIdle: true },
            });
          }
        }
      }

      if (notifications.length > 0) {
        await LocalNotifications.schedule({ notifications });
        pushInboxNotification(
          'تمت جدولة التنبيهات',
          `جُدول ${notifications.length} تنبيهًا للأيام الـ ${days} القادمة في ${city.name}.`
        );
      }

      return {
        granted: true,
        scheduledCount: notifications.length,
        daysCovered: days,
        mode: 'native-local',
        message: `تمت جدولة ${notifications.length} تنبيهًا لـ ${days} أيام قادمة بنجاح.`,
      };
    } catch {
      return {
        granted: false,
        scheduledCount: 0,
        daysCovered: 0,
        mode: 'unavailable',
        message: 'تعذّرت جدولة التنبيهات المحلية على هذا الجهاز.',
      };
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    const res = await Notification.requestPermission();
    if (res !== 'granted') {
      return {
        granted: false,
        scheduledCount: 0,
        daysCovered: 0,
        mode: 'web-notification',
        message: 'تم رفض إذن إشعارات المتصفح. يمكنك تعديله من إعدادات المتصفح.',
      };
    }
    const activeCount =
      Object.values(options.enabledPrayers).filter(Boolean).length +
      (options.azkarMorning ? 1 : 0) +
      (options.azkarEvening ? 1 : 0);
    pushInboxNotification(
      'تنبيهات المتصفح مفعّلة',
      'تعمل تنبيهات الويب أثناء فتح التطبيق؛ لتنبيهات الخلفية الدائمة يُفضّل تطبيق أندرويد/آيفون.'
    );
    return {
      granted: true,
      scheduledCount: activeCount,
      daysCovered: 1,
      mode: 'web-notification',
      message:
        'تنبيهات المتصفح مفعّلة أثناء بقاء التبويب نشطًا. لتنبيهات الخلفية والشاشة مغلقة استخدم نسخة التطبيق المثبتة.',
    };
  }

  return {
    granted: false,
    scheduledCount: 0,
    daysCovered: 0,
    mode: 'unavailable',
    message: 'هذا المتصفح لا يدعم واجهة الإشعارات.',
  };
}

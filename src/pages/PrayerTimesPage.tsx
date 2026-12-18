import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Bell,
  BellOff,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CALCULATION_METHOD_OPTIONS,
  DEFAULT_PRAYER_OFFSETS,
  PRAYER_PREFS_STORAGE_KEY,
  getHijriDateInfo,
  getMonthlyPrayerSchedule,
  getPrayerTimes,
  getQiblaBearing,
  getResolvedCityFromPrefs,
  loadStoredPrayerPrefs,
  searchGlobalCities,
  type PrayerCity,
  type PrayerNameKey,
  type StoredPrayerPrefs,
} from '../services/prayerTimes';
import { planRollingNotifications } from '../services/notificationPlanner';
import { toArabicDigits } from '../utils/arabicNumbers';
import { triggerHaptic } from '../platform';
import {
  Button,
  IconButton,
  ListGroup,
  ListRow,
  ScreenHeader,
  Segmented,
  Sheet,
  Surface,
} from '../design/ui';
import { useUiStore, useUserDataStore } from '../stores';

const PRAYER_LIST: Array<{ key: PrayerNameKey; label: string }> = [
  { key: 'fajr', label: 'الفجر' },
  { key: 'sunrise', label: 'الشروق' },
  { key: 'dhuhr', label: 'الظهر' },
  { key: 'asr', label: 'العصر' },
  { key: 'maghrib', label: 'المغرب' },
  { key: 'isha', label: 'العشاء' },
];

export const PrayerTimesPage: React.FC = () => {
  const navigate = useNavigate();
  const settings = useUserDataStore((s) => s.settings);
  const updateSettings = useUserDataStore((s) => s.updateSettings);
  const showToast = useUiStore((s) => s.showToast);

  const [prefs, setPrefs] = useState<StoredPrayerPrefs>(() => loadStoredPrayerPrefs());
  const [nowTick, setNowTick] = useState(() => new Date());
  const [citySheetOpen, setCitySheetOpen] = useState(false);
  const [methodSheetOpen, setMethodSheetOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<PrayerCity[]>([]);
  const [manualLat, setManualLat] = useState('30.0444');
  const [manualLng, setManualLng] = useState('31.2357');
  const [schedulingNotif, setSchedulingNotif] = useState(false);

  const savePrefs = (updater: (prev: StoredPrayerPrefs) => StoredPrayerPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(PRAYER_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!citySheetOpen) return;
    let active = true;
    searchGlobalCities(cityQuery, 30).then((res) => {
      if (active) setCityResults(res);
    });
    return () => {
      active = false;
    };
  }, [cityQuery, citySheetOpen]);

  const selectedCity = getResolvedCityFromPrefs(prefs);
  const lat = prefs.customCoords ? prefs.customCoords.lat : selectedCity.latitude;
  const lng = prefs.customCoords ? prefs.customCoords.lng : selectedCity.longitude;
  const timeZone = prefs.customCoords ? prefs.customCoords.timeZone : selectedCity.timeZone;

  const prayerData = useMemo(
    () =>
      getPrayerTimes(
        lat,
        lng,
        prefs.method || selectedCity.method,
        timeZone,
        prefs.madhab,
        prefs.offsets,
        settings.digitsMode,
        nowTick
      ),
    [
      lat,
      lng,
      prefs.method,
      selectedCity.method,
      timeZone,
      prefs.madhab,
      prefs.offsets,
      settings.digitsMode,
      nowTick,
    ]
  );

  const hijri = useMemo(
    () => getHijriDateInfo(nowTick, settings.digitsMode),
    [nowTick, settings.digitsMode]
  );

  const qibla = useMemo(() => getQiblaBearing(lat, lng), [lat, lng]);

  const handleRequestGPS = () => {
    if (!navigator.geolocation) {
      showToast('خدمة الموقع غير متاحة في هذا المتصفح', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || selectedCity.timeZone;
        savePrefs((p) => ({
          ...p,
          useGPS: true,
          cityName: 'الموقع الحالي',
          customCoords: {
            lat: Number(pos.coords.latitude.toFixed(4)),
            lng: Number(pos.coords.longitude.toFixed(4)),
            timeZone: tz,
          },
        }));
        setCitySheetOpen(false);
        showToast('تم تحديد موقعك الجغرافي لحساب المواقيت', 'success');
      },
      () => {
        showToast('تعذّر الوصول للموقع الجغرافي — اختر المدينة يدويًا', 'warning');
      }
    );
  };

  const handleApplyManualCoords = () => {
    const parsedLat = Number(manualLat);
    const parsedLng = Number(manualLng);
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      showToast('إحداثيات غير صالحة', 'danger');
      return;
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || selectedCity.timeZone;
    savePrefs((p) => ({
      ...p,
      useGPS: false,
      cityName: 'إحداثيات مخصصة',
      customCoords: {
        lat: Number(parsedLat.toFixed(4)),
        lng: Number(parsedLng.toFixed(4)),
        timeZone: tz,
      },
    }));
    setCitySheetOpen(false);
    showToast('تم تطبيق الإحداثيات اليدوية', 'success');
  };

  const handleScheduleNotifications = async () => {
    setSchedulingNotif(true);
    try {
      const res = await planRollingNotifications({
        enabledPrayers: prefs.enabledPrayers,
        azkarMorning: settings.notifAzkarMorning,
        azkarEvening: settings.notifAzkarEvening,
        days: 7,
      });
      if (res.granted) {
        updateSettings({ notifAdhan: true });
        showToast(res.message, 'success');
      } else {
        showToast(res.message, 'warning');
      }
    } finally {
      setSchedulingNotif(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <ScreenHeader
        title="مواقيت الصلاة"
        action={
          <IconButton
            label="إعدادات الحساب والضبط"
            variant="ghost"
            onClick={() => setMethodSheetOpen(true)}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </IconButton>
        }
      />

      <div className="max-w-3xl w-full mx-auto px-4 py-4 space-y-4">
        {/* Hero Next Prayer & Hijri Card */}
        <Surface variant="elevated" padding="md" className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs text-[var(--ink-2)]">{hijri.formatted}</p>
              <h2 className="font-amiri text-2xl font-bold text-[var(--ink)] mt-1">
                {prayerData.nextPrayer} · {prayerData.nextPrayerTime}
              </h2>
              <p className="text-xs font-medium text-[var(--primary)] mt-0.5">
                متبقي {prayerData.timeRemaining}
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              icon={<MapPin className="w-4 h-4" />}
              onClick={() => setCitySheetOpen(true)}
            >
              {prefs.useGPS ? 'الموقع الحالي' : selectedCity.name}
            </Button>
          </div>

          {/* Friday or Ramadan contextual reminder */}
          {hijri.isFriday && (
            <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--primary)] font-medium">
                جمعة مباركة — يُستحب قراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ
              </span>
              <Link
                to="/read/18"
                className="text-xs font-semibold text-[var(--primary)] whitespace-nowrap"
              >
                فتح الكهف
              </Link>
            </div>
          )}

          {hijri.isRamadan && (
            <div className="pt-2 border-t border-[var(--line)] text-xs text-[var(--gold)] font-medium">
              شهر رمضان المبارك — أذان المغرب {prayerData.maghrib} · الفجر {prayerData.fajr}
            </div>
          )}
        </Surface>

        {/* Quick Links: Qibla + Monthly Calendar */}
        <div className="grid grid-cols-2 gap-2.5">
          <Button
            variant="secondary"
            icon={<Compass className="w-4 h-4 text-[var(--primary)]" />}
            onClick={() => navigate('/prayer/qibla')}
          >
            القبلة ({toArabicDigits(qibla.degrees, settings.digitsMode)}°)
          </Button>
          <Button
            variant="secondary"
            icon={<Calendar className="w-4 h-4 text-[var(--primary)]" />}
            onClick={() => navigate('/prayer/month')}
          >
            التقويم الشهري
          </Button>
        </div>

        {/* Prayer Times Table */}
        <ListGroup>
          {PRAYER_LIST.map((item) => {
            const timeValue = prayerData[item.key];
            const isNext = prayerData.nextPrayer.startsWith(item.label);
            const notifEnabled = Boolean(prefs.enabledPrayers[item.key]);
            return (
              <ListRow
                key={item.key}
                title={item.label}
                subtitle={isNext ? 'الصلاة القادمة' : undefined}
                trailing={
                  <div className="flex items-center gap-3">
                    <span
                      className={`text-sm tabular-nums ${
                        isNext ? 'font-semibold text-[var(--primary)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {timeValue}
                    </span>
                    {item.key !== 'sunrise' && (
                      <IconButton
                        label={notifEnabled ? `كتم تنبيه ${item.label}` : `تفعيل تنبيه ${item.label}`}
                        variant="ghost"
                        onClick={() => {
                          triggerHaptic('light', settings.hapticsEnabled);
                          savePrefs((p) => ({
                            ...p,
                            enabledPrayers: {
                              ...p.enabledPrayers,
                              [item.key]: !notifEnabled,
                            },
                          }));
                        }}
                      >
                        {notifEnabled ? (
                          <Bell className="w-4 h-4 text-[var(--primary)]" />
                        ) : (
                          <BellOff className="w-4 h-4 text-[var(--ink-2)]" />
                        )}
                      </IconButton>
                    )}
                  </div>
                }
              />
            );
          })}
        </ListGroup>

        {/* Contextual Schedule 7-day Notifications Button */}
        <Button
          variant="primary"
          fullWidth
          disabled={schedulingNotif}
          icon={<Bell className="w-4 h-4" />}
          onClick={handleScheduleNotifications}
        >
          {schedulingNotif ? 'جاري جدولة التنبيهات...' : 'تفعيل وجدولة تنبيهات الأذان (٧ أيام)'}
        </Button>
      </div>

      {/* City Picker Sheet (5,000 Global Cities) */}
      <Sheet
        open={citySheetOpen}
        onClose={() => setCitySheetOpen(false)}
        title="اختيار المدينة أو الموقع"
      >
        <div className="space-y-4">
          <Button variant="primary" fullWidth icon={<MapPin className="w-4 h-4" />} onClick={handleRequestGPS}>
            تحديد موقعي تلقائيًا (GPS)
          </Button>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ink-2)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="ابحث في ٥٠٠٠ مدينة حول العالم..."
              aria-label="البحث عن مدينة"
              className="w-full h-11 ps-9 pe-3 rounded-sm bg-[var(--surface-2)] border border-[var(--line)] text-sm text-[var(--ink)]"
            />
          </div>

          <ListGroup>
            {cityResults.map((c) => (
              <ListRow
                key={`${c.name}|${c.country}|${c.latitude}`}
                title={c.name}
                subtitle={`${c.country} · ${c.timeZone}`}
                onClick={() => {
                  savePrefs((p) => ({
                    ...p,
                    useGPS: false,
                    cityName: c.name,
                    customCity: c,
                    customCoords: null,
                    method: c.method,
                  }));
                  setCitySheetOpen(false);
                  showToast(`تم تعيين المدينة: ${c.name}`, 'success');
                }}
              />
            ))}
          </ListGroup>

          <div className="pt-3 border-t border-[var(--line)] space-y-2">
            <p className="text-xs font-semibold text-[var(--ink-2)]">إدخال إحداثيات يدوية</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.0001"
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                aria-label="خط العرض"
                className="h-10 px-3 rounded-sm bg-[var(--surface-2)] border border-[var(--line)] text-xs text-[var(--ink)]"
                placeholder="خط العرض"
              />
              <input
                type="number"
                step="0.0001"
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                aria-label="خط الطول"
                className="h-10 px-3 rounded-sm bg-[var(--surface-2)] border border-[var(--line)] text-xs text-[var(--ink)]"
                placeholder="خط الطول"
              />
            </div>
            <Button variant="secondary" size="sm" fullWidth onClick={handleApplyManualCoords}>
              تطبيق الإحداثيات
            </Button>
          </div>
        </div>
      </Sheet>

      {/* Calculation Method, Madhab & Offsets Sheet */}
      <Sheet
        open={methodSheetOpen}
        onClose={() => setMethodSheetOpen(false)}
        title="ضبط حساب المواقيت"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="prayer-method-select" className="block text-xs text-[var(--ink-2)]">
              طريقة الحساب المعتمدة
            </label>
            <select
              id="prayer-method-select"
              value={prefs.method}
              onChange={(e) => savePrefs((p) => ({ ...p, method: e.target.value }))}
              className="w-full h-11 px-3 rounded-sm bg-[var(--surface-2)] border border-[var(--line)] text-sm text-[var(--ink)]"
            >
              {CALCULATION_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs text-[var(--ink-2)]">مذهب صلاة العصر</span>
            <Segmented
              value={prefs.madhab}
              onChange={(val) => savePrefs((p) => ({ ...p, madhab: val }))}
              ariaLabel="مذهب صلاة العصر"
              className="w-full"
              options={[
                { value: 'shafi', label: 'الجمهور (الشافعي والمالكي والحنبلي)' },
                { value: 'hanafi', label: 'الحنفي' },
              ]}
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--ink-2)]">التعديل اليدوي (بالدقائق)</span>
              <button
                type="button"
                onClick={() => savePrefs((p) => ({ ...p, offsets: { ...DEFAULT_PRAYER_OFFSETS } }))}
                className="text-xs text-[var(--primary)] font-semibold cursor-pointer"
              >
                إعادة للصفر
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {PRAYER_LIST.map((p) => (
                <div key={p.key} className="space-y-1">
                  <label className="block text-xs text-[var(--ink-2)]">{p.label}</label>
                  <input
                    type="number"
                    min={-30}
                    max={30}
                    value={prefs.offsets[p.key] || 0}
                    onChange={(e) => {
                      const val = Math.max(-30, Math.min(30, Number(e.target.value) || 0));
                      savePrefs((prev) => ({
                        ...prev,
                        offsets: { ...prev.offsets, [p.key]: val },
                      }));
                    }}
                    className="w-full h-10 px-2 rounded-sm bg-[var(--surface-2)] border border-[var(--line)] text-xs text-center tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </Sheet>
    </div>
  );
};

export const QiblaPage: React.FC = () => {
  const digitsMode = useUserDataStore((s) => s.settings.digitsMode);
  const prefs = useMemo(() => loadStoredPrayerPrefs(), []);
  const city = getResolvedCityFromPrefs(prefs);
  const lat = prefs.customCoords ? prefs.customCoords.lat : city.latitude;
  const lng = prefs.customCoords ? prefs.customCoords.lng : city.longitude;
  const qibla = useMemo(() => getQiblaBearing(lat, lng), [lat, lng]);

  const [heading, setHeading] = useState<number | null>(null);
  const [sensorStatus, setSensorStatus] = useState<'idle' | 'live' | 'unsupported'>('idle');

  useEffect(() => {
    const onOrientation = (ev: DeviceOrientationEvent) => {
      const webkitHeading = (ev as unknown as { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setHeading(webkitHeading);
        setSensorStatus('live');
      } else if (typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
        setHeading((360 - ev.alpha) % 360);
        setSensorStatus('live');
      }
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, []);

  const requestCompassPermission = async () => {
    const devOri = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res !== 'granted') setSensorStatus('unsupported');
      } catch {
        setSensorStatus('unsupported');
      }
    } else if (heading === null) {
      setSensorStatus('unsupported');
    }
  };

  const dialRotation = heading !== null ? qibla.degrees - heading : qibla.degrees;

  return (
    <div className="min-h-dvh flex flex-col">
      <ScreenHeader title="اتجاه القبلة الشريفة" backTo="/prayer" />

      <div className="max-w-xl w-full mx-auto px-4 py-6 space-y-6 text-center">
        <Surface variant="elevated" padding="lg" className="space-y-6">
          <div className="space-y-1">
            <p className="text-xs text-[var(--ink-2)]">
              الموقع: {prefs.useGPS ? 'الموقع الحالي' : city.name}
            </p>
            <h2 className="font-amiri text-2xl font-bold text-[var(--primary)]">
              {toArabicDigits(qibla.degrees, digitsMode)}° — {qibla.directionLabel}
            </h2>
          </div>

          {/* Vector Qibla Compass Dial */}
          <div className="relative w-56 h-56 mx-auto rounded-full border-2 border-[var(--line-strong)] bg-[var(--surface-2)] flex items-center justify-center">
            <span className="absolute top-2 text-xs font-semibold text-[var(--ink-2)]">ش</span>
            <span className="absolute bottom-2 text-xs font-semibold text-[var(--ink-2)]">ج</span>
            <span className="absolute end-3 text-xs font-semibold text-[var(--ink-2)]">شر</span>
            <span className="absolute start-3 text-xs font-semibold text-[var(--ink-2)]">غ</span>

            <div
              className="w-40 h-40 transition-transform duration-300 flex items-center justify-center"
              style={{ transform: `rotate(${dialRotation}deg)` }}
            >
              <svg viewBox="0 0 100 100" className="w-32 h-32" aria-hidden="true">
                <polygon points="50,8 62,54 50,46 38,54" fill="var(--primary)" />
                <polygon points="50,92 58,54 50,60 42,54" fill="var(--line-strong)" />
                <circle cx="50" cy="50" r="6" fill="var(--gold)" />
              </svg>
            </div>
          </div>

          <div className="space-y-2">
            {sensorStatus === 'live' ? (
              <p className="text-xs text-[var(--success)] font-medium">
                البوصلة الحية مفعّلة — وجّه أعلى الهاتف نحو السهم الأخضر
              </p>
            ) : (
              <>
                <p className="text-xs text-[var(--ink-2)]">
                  الزاوية المحسوبة من الشمال الجغرافي الحقيقي نحو الكعبة المشرفة
                </p>
                <Button variant="secondary" size="sm" onClick={requestCompassPermission}>
                  تفعيل حساس البوصلة الحية
                </Button>
                {sensorStatus === 'unsupported' && (
                  <p className="text-xs text-[var(--ink-2)]">
                    جهازك الحالي لا يوفّر حساس بوصلة مغناطيسية؛ اعتمد على الزاوية الموضحة من الشمال الحقيقي.
                  </p>
                )}
              </>
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
};

export const MonthlyPrayerPage: React.FC = () => {
  const digitsMode = useUserDataStore((s) => s.settings.digitsMode);
  const prefs = useMemo(() => loadStoredPrayerPrefs(), []);
  const city = getResolvedCityFromPrefs(prefs);
  const lat = prefs.customCoords ? prefs.customCoords.lat : city.latitude;
  const lng = prefs.customCoords ? prefs.customCoords.lng : city.longitude;
  const timeZone = prefs.customCoords ? prefs.customCoords.timeZone : city.timeZone;

  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const rows = useMemo(
    () =>
      getMonthlyPrayerSchedule(
        cursor.year,
        cursor.month,
        lat,
        lng,
        prefs.method || city.method,
        timeZone,
        prefs.madhab,
        prefs.offsets,
        digitsMode
      ),
    [cursor, lat, lng, prefs.method, city.method, timeZone, prefs.madhab, prefs.offsets, digitsMode]
  );

  const monthLabel = useMemo(() => {
    const d = new Date(cursor.year, cursor.month, 1);
    return toArabicDigits(
      d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' }),
      digitsMode
    );
  }, [cursor, digitsMode]);

  const stepMonth = (delta: number) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <ScreenHeader title="التقويم الشهري للصلاة" backTo="/prayer" />

      <div className="max-w-4xl w-full mx-auto px-4 py-4 space-y-4">
        <div className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-md px-3 py-2">
          <IconButton label="الشهر السابق" variant="ghost" onClick={() => stepMonth(-1)}>
            <ChevronRight className="w-5 h-5" />
          </IconButton>
          <div className="text-center">
            <div className="font-amiri text-lg font-bold text-[var(--ink)]">{monthLabel}</div>
            <div className="text-xs text-[var(--ink-2)]">{city.name}</div>
          </div>
          <IconButton label="الشهر التالي" variant="ghost" onClick={() => stepMonth(1)}>
            <ChevronLeft className="w-5 h-5" />
          </IconButton>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-md overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-[var(--surface-2)] text-[var(--ink-2)] border-b border-[var(--line)]">
              <tr>
                <th className="py-2.5 px-2 font-semibold text-start">التاريخ</th>
                <th className="py-2.5 px-2 font-semibold text-start">الفجر</th>
                <th className="py-2.5 px-2 font-semibold text-start">الظهر</th>
                <th className="py-2.5 px-2 font-semibold text-start">العصر</th>
                <th className="py-2.5 px-2 font-semibold text-start">المغرب</th>
                <th className="py-2.5 px-2 font-semibold text-start">العشاء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map((r) => (
                <tr
                  key={r.day}
                  className={
                    r.isToday
                      ? 'bg-[var(--primary-tint)] font-semibold'
                      : r.isFriday
                      ? 'bg-[var(--surface-2)]/60'
                      : ''
                  }
                >
                  <td className="py-2 px-2 whitespace-nowrap">
                    <div className="text-[var(--ink)]">{r.hijriLabel}</div>
                    <div className="text-[var(--ink-2)]">
                      {r.gregorianLabel}
                      {r.isFriday ? ' · الجمعة' : ''}
                    </div>
                  </td>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap">{r.fajr}</td>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap">{r.dhuhr}</td>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap">{r.asr}</td>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap">{r.maghrib}</td>
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap">{r.isha}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  deleteUser,
  signOut,
  updateProfile,
  type ActionCodeSettings,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  increment,
  type Firestore,
} from 'firebase/firestore';
import {
  getStorage,
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AdhanVoice,
  AppMakerConfig,
  AuditLogEntry,
  Recitation,
  RecitationTiming,
  ReciterProfile,
  UserProfile,
  UserRole,
} from '../types';
import { DEFAULT_ADHAN_VOICES, mergeAdhanVoices } from '../data/adhanVoices';
import { getShareableAppUrl, isNativePlatform } from '../platform';
import { migrateLegacyTimings } from '../utils/quranSync';

const app = initializeApp(firebaseConfig);

const configuredRecaptchaKey = (
  import.meta.env.VITE_RECAPTCHA_SITE_KEY ||
  (firebaseConfig as { recaptchaSiteKey?: string }).recaptchaSiteKey ||
  ''
).trim();

if (typeof window !== 'undefined' && configuredRecaptchaKey.length > 0) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(configuredRecaptchaKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Non-blocking if environment prevents App Check initialization
  }
}

export const auth = getAuth(app);
auth.languageCode = 'ar';

const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
let initializedDb: Firestore;
try {
  initializedDb = initializeFirestore(
    app,
    {
      experimentalAutoDetectLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    },
    databaseId
  );
} catch {
  // Fallback when persistent IndexedDB cache is blocked (private browsing / restricted WebView)
  initializedDb = getFirestore(app, databaseId);
}
export const db = initializedDb;
export const storage = getStorage(app);

async function testConnection() {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

function getAuthActionCodeSettings(): ActionCodeSettings | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const url = getShareableAppUrl();
    if (!/^https?:\/\//i.test(url)) return undefined;
    return {
      url,
      handleCodeInApp: false,
    };
  } catch {
    return undefined;
  }
}

export const BOOTSTRAP_OWNER_EMAIL = 'iso84268e@gmail.com';
export const BOOTSTRAP_READER_EMAIL = 'fareedhosiensinger@gmail.com';
const MAKER_CONFIG_CACHE_KEY = 'fareed_maker_config_cache_v1';

export const DEFAULT_MAKER_CONFIG: AppMakerConfig = {
  makerTitle: 'بقلم إسلام رمضان',
  makerName: 'إسلام رمضان',
  copyrightText: '© ٢٠٢٦ — جميع الحقوق محفوظة',
  introCreditSubtext: 'تلاوات خاشعة برواية حفص عن عاصم',
  dedicationEnabled: true,
  dedicationText: 'على روح خال القارئ',
  dedicationSubtext:
    'اللهم ارحم خالي واغفر له، واجعل القرآن شفيعًا له، وبارك في أبي وأمي، واجزهما عني خير الجزاء، فقد كانا بعد فضل الله سببًا في تعليمي كتابه. 🤍',
  dedicationDurationMs: 3600,
  dedicationSubtextDurationMs: 6400,
  dedicationSubtextHoldMs: 1400,
  penWriteDurationMs: 4600,
  makerHoldDurationMs: 700,
  makerSlideDurationMs: 1350,
  reciterDurationMs: 4400,
  channels: [],
  updatedAt: 0,
};

function readCachedMakerConfig(): AppMakerConfig {
  try {
    const raw = localStorage.getItem(MAKER_CONFIG_CACHE_KEY);
    if (!raw) return DEFAULT_MAKER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AppMakerConfig>;
    return normalizeMakerConfig(parsed);
  } catch {
    return DEFAULT_MAKER_CONFIG;
  }
}

export function cacheMakerConfig(config: AppMakerConfig): void {
  try {
    localStorage.setItem(MAKER_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function normalizeMakerConfig(data: Partial<AppMakerConfig>): AppMakerConfig {
  const rawTitle = data.makerTitle || '';
  const normalizedTitle =
    !rawTitle || /\u0635\u064E?\u0646\u0652?\u0639\u064E?\u0629/.test(rawTitle)
      ? DEFAULT_MAKER_CONFIG.makerTitle
      : rawTitle;
  const clampMs = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.max(min, Math.min(max, Math.round(v)))
      : fallback;

  return {
    ...DEFAULT_MAKER_CONFIG,
    ...data,
    makerTitle: normalizedTitle,
    dedicationEnabled:
      typeof data.dedicationEnabled === 'boolean'
        ? data.dedicationEnabled
        : DEFAULT_MAKER_CONFIG.dedicationEnabled,
    dedicationText:
      typeof data.dedicationText === 'string'
        ? data.dedicationText
        : DEFAULT_MAKER_CONFIG.dedicationText,
    dedicationSubtext:
      typeof data.dedicationSubtext === 'string'
        ? data.dedicationSubtext
        : DEFAULT_MAKER_CONFIG.dedicationSubtext,
    dedicationDurationMs: clampMs(
      data.dedicationDurationMs,
      DEFAULT_MAKER_CONFIG.dedicationDurationMs!,
      800,
      12000
    ),
    dedicationSubtextDurationMs: clampMs(
      data.dedicationSubtextDurationMs,
      DEFAULT_MAKER_CONFIG.dedicationSubtextDurationMs!,
      1200,
      20000
    ),
    dedicationSubtextHoldMs: clampMs(
      data.dedicationSubtextHoldMs,
      DEFAULT_MAKER_CONFIG.dedicationSubtextHoldMs!,
      400,
      8000
    ),
    penWriteDurationMs: clampMs(
      data.penWriteDurationMs,
      DEFAULT_MAKER_CONFIG.penWriteDurationMs!,
      600,
      8000
    ),
    makerHoldDurationMs: clampMs(
      data.makerHoldDurationMs,
      DEFAULT_MAKER_CONFIG.makerHoldDurationMs!,
      400,
      8000
    ),
    makerSlideDurationMs: clampMs(
      data.makerSlideDurationMs,
      DEFAULT_MAKER_CONFIG.makerSlideDurationMs!,
      350,
      3000
    ),
    reciterDurationMs: clampMs(
      data.reciterDurationMs,
      DEFAULT_MAKER_CONFIG.reciterDurationMs!,
      800,
      12000
    ),
    channels: Array.isArray(data.channels)
      ? [...data.channels].sort((a, b) => a.order - b.order)
      : [],
  };
}

const RECITER_PROFILE_CACHE_KEY = 'fareed_reciter_profile_cache_v1';

export const DEFAULT_RECITER_PROFILE: ReciterProfile = {
  name: 'القارئ فريد حسين',
  bio: 'قارئ لكتاب الله الكريم برواية حفص عن عاصم من طريق الشاطبية، يتميز بتلاواته الخاشعة الندية وتجويده المتقن.',
  avatarUrl: `${import.meta.env.BASE_URL || '/'}assets/images/reciter-portrait-512.webp`,
  portraitFocalPoint: { x: 50, y: 20 },
  socialLinks: {},
};

export function normalizeReciterProfile(data?: Partial<ReciterProfile>): ReciterProfile {
  const rawName = (data?.name || '').trim();
  const normalizedName = !rawName
    ? DEFAULT_RECITER_PROFILE.name
    : rawName
        .replace(/القارئ\s+الشيخ\s+/g, 'القارئ ')
        .replace(/^الشيخ\s+/, 'القارئ ');
  return {
    ...DEFAULT_RECITER_PROFILE,
    ...data,
    name: normalizedName,
    portraitFocalPoint: {
      x:
        typeof data?.portraitFocalPoint?.x === 'number' &&
        Number.isFinite(data.portraitFocalPoint.x)
          ? Math.max(0, Math.min(100, Math.round(data.portraitFocalPoint.x)))
          : 50,
      y:
        typeof data?.portraitFocalPoint?.y === 'number' &&
        Number.isFinite(data.portraitFocalPoint.y)
          ? Math.max(0, Math.min(100, Math.round(data.portraitFocalPoint.y)))
          : 20,
    },
    socialLinks: { ...(data?.socialLinks || {}) },
  };
}

export function cacheReciterProfile(profile: ReciterProfile): void {
  try {
    localStorage.setItem(RECITER_PROFILE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function readCachedReciterProfile(): ReciterProfile {
  try {
    const raw = localStorage.getItem(RECITER_PROFILE_CACHE_KEY);
    if (!raw) return DEFAULT_RECITER_PROFILE;
    return normalizeReciterProfile(JSON.parse(raw) as Partial<ReciterProfile>);
  } catch {
    return DEFAULT_RECITER_PROFILE;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Resolves the user's effective role with explicit `roles/{uid}` override support
 * so the owner can demote or revoke even the bootstrap reader account.
 * All writes remain strictly enforced by `firestore.rules` and `storage.rules`.
 */
export async function resolveUserRole(user: User): Promise<UserRole> {
  if (
    user.emailVerified === true &&
    user.email?.toLowerCase() === BOOTSTRAP_OWNER_EMAIL
  ) {
    return 'owner';
  }

  try {
    const roleSnap = await getDoc(doc(db, 'roles', user.uid));
    if (roleSnap.exists()) {
      const r = roleSnap.data()?.role;
      if (r === 'owner' || r === 'reader' || r === 'listener') {
        return r;
      }
    }
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code !== 'unavailable') {
      console.warn('Could not read roles/{uid} document:', code || err);
    }
  }

  if (
    user.emailVerified === true &&
    user.email?.toLowerCase() === BOOTSTRAP_READER_EMAIL
  ) {
    return 'reader';
  }

  try {
    const tokenResult = await user.getIdTokenResult();
    const claimRole = tokenResult.claims?.role;
    if (claimRole === 'owner' || claimRole === 'reader') {
      return claimRole;
    }
  } catch {
    // ignore claim fetch issues
  }

  return 'listener';
}

export function subscribeToCurrentUserRole(
  user: User,
  onRoleChange: (role: UserRole) => void
): () => void {
  return onSnapshot(
    doc(db, 'roles', user.uid),
    async (roleSnap) => {
      if (
        user.emailVerified === true &&
        user.email?.toLowerCase() === BOOTSTRAP_OWNER_EMAIL
      ) {
        onRoleChange('owner');
        return;
      }
      if (roleSnap.exists()) {
        const r = roleSnap.data()?.role;
        if (r === 'owner' || r === 'reader' || r === 'listener') {
          onRoleChange(r);
          return;
        }
      }
      if (
        user.emailVerified === true &&
        user.email?.toLowerCase() === BOOTSTRAP_READER_EMAIL
      ) {
        onRoleChange('reader');
        return;
      }
      try {
        const tokenResult = await user.getIdTokenResult();
        const claimRole = tokenResult.claims?.role;
        if (claimRole === 'owner' || claimRole === 'reader') {
          onRoleChange(claimRole);
          return;
        }
      } catch {
        // ignore claim fetch issues
      }
      onRoleChange('listener');
    },
    (err) => {
      const code = (err as { code?: string })?.code;
      if (code !== 'permission-denied' && code !== 'unavailable') {
        console.warn('Role listener unavailable:', code || err.message);
      }
    }
  );
}

const PLACEHOLDER_USER_NAME = 'مستخدم كريم';

export function deriveDisplayName(
  rawName?: string | null,
  email?: string | null,
  fallbackName?: string | null
): string {
  const candidates = [rawName, fallbackName];
  for (const c of candidates) {
    const trimmed = (c || '').trim();
    if (trimmed && trimmed !== PLACEHOLDER_USER_NAME) {
      return trimmed;
    }
  }
  const emailPrefix = (email || '').split('@')[0]?.trim();
  if (emailPrefix) {
    return emailPrefix;
  }
  return PLACEHOLDER_USER_NAME;
}

export async function ensureUserProfile(
  user: User,
  explicitDisplayName?: string
): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const resolvedRole = await resolveUserRole(user);
  const providerId = user.providerData?.[0]?.providerId;
  const preferredName = deriveDisplayName(
    explicitDisplayName || user.displayName,
    user.email
  );

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      const effectiveRole: UserRole = resolvedRole;
      const nextName = deriveDisplayName(
        explicitDisplayName || user.displayName,
        user.email,
        existing.displayName
      );
      const needsNameBackfill =
        nextName !== PLACEHOLDER_USER_NAME &&
        (!existing.displayName || existing.displayName === PLACEHOLDER_USER_NAME);

      if (needsNameBackfill || (!existing.email && user.email)) {
        await updateDoc(userRef, {
          displayName: nextName,
          ...(user.email ? { email: user.email } : {}),
          ...(user.photoURL ? { photoURL: user.photoURL } : {}),
        }).catch(() => {});
      }

      return {
        ...existing,
        uid: user.uid,
        email: user.email || existing.email,
        displayName: nextName,
        photoURL: user.photoURL || existing.photoURL,
        role: effectiveRole,
        emailVerified: user.emailVerified,
        providerId,
      };
    }

    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email,
      displayName: preferredName,
      photoURL: user.photoURL,
      role: 'listener',
      createdAt: Date.now(),
    };
    await setDoc(userRef, newProfile);
    return {
      ...newProfile,
      role: resolvedRole,
      emailVerified: user.emailVerified,
      providerId,
    };
  } catch {
    return {
      uid: user.uid,
      email: user.email,
      displayName: preferredName,
      photoURL: user.photoURL,
      role: resolvedRole,
      emailVerified: user.emailVerified,
      providerId,
    };
  }
}

export async function setUserReaderRole(params: {
  targetUid: string;
  targetEmail?: string | null;
  targetName?: string | null;
  nextRole: 'reader' | 'listener';
  actorUid: string;
}): Promise<void> {
  const { targetUid, targetEmail, targetName, nextRole, actorUid } = params;
  if (!targetUid || targetUid === actorUid) {
    throw Object.assign(new Error('لا يمكن تعديل صلاحية حسابك الحالي من هنا.'), {
      code: 'invalid-argument',
    });
  }
  const now = Date.now();
  try {
    await setDoc(
      doc(db, 'roles', targetUid),
      {
        uid: targetUid,
        role: nextRole,
        updatedAt: now,
        updatedBy: actorUid,
      },
      { merge: true }
    );
  } catch (err) {
    const code = (err as { code?: string })?.code || 'unknown';
    const message = err instanceof Error ? err.message : String(err);
    console.error('Firestore Role Update Error:', {
      operationType: 'write',
      path: `roles/${targetUid}`,
      code,
      message,
      actorUid,
      targetUid,
      nextRole,
      actorEmail: auth.currentUser?.email,
      actorEmailVerified: auth.currentUser?.emailVerified,
    });
    throw err;
  }

  await setDoc(
    doc(db, 'users', targetUid),
    {
      uid: targetUid,
      role: nextRole,
      ...(targetEmail ? { email: targetEmail } : {}),
      ...(targetName ? { displayName: targetName } : {}),
      updatedAt: now,
    },
    { merge: true }
  ).catch((err) => {
    console.warn('Could not mirror role onto users/{uid} document:', {
      path: `users/${targetUid}`,
      code: (err as { code?: string })?.code || 'unknown',
    });
  });

  await appendAuditLog({
    actorUid,
    action: nextRole === 'reader' ? 'PROMOTE_READER' : 'DEMOTE_LISTENER',
    target: `roles/${targetUid}`,
    summary:
      nextRole === 'reader'
        ? `ترقية ${targetName || targetEmail || targetUid} إلى صلاحية القارئ`
        : `إعادة ${targetName || targetEmail || targetUid} إلى صلاحية مستمع`,
  });
}

export async function updateUserDisplayNameByOwner(
  targetUid: string,
  displayName: string,
  actorUid: string
): Promise<void> {
  const cleanName = displayName.trim();
  if (!cleanName) throw new Error('الاسم لا يمكن أن يكون فارغًا.');
  await updateDoc(doc(db, 'users', targetUid), {
    displayName: cleanName,
    updatedAt: Date.now(),
  });
  await appendAuditLog({
    actorUid,
    action: 'UPDATE_USER_NAME',
    target: `users/${targetUid}`,
    summary: `تحديث اسم المستخدم إلى ${cleanName}`,
  });
}

export async function deleteUserByOwner(params: {
  targetUid: string;
  targetEmail?: string | null;
  targetName?: string | null;
  actorUid: string;
}): Promise<void> {
  const { targetUid, targetEmail, targetName, actorUid } = params;
  if (!targetUid || targetUid === actorUid) {
    throw Object.assign(new Error('لا يمكن حذف حسابك الحالي من هنا.'), {
      code: 'invalid-argument',
    });
  }
  const normalizedEmail = (targetEmail || '').trim().toLowerCase();
  const now = Date.now();
  try {
    if (normalizedEmail === BOOTSTRAP_READER_EMAIL) {
      // Keep an explicit listener override so the bootstrap reader email cannot re-activate reader access.
      await setDoc(
        doc(db, 'roles', targetUid),
        {
          uid: targetUid,
          role: 'listener',
          updatedAt: now,
          updatedBy: actorUid,
        },
        { merge: true }
      );
    } else {
      await deleteDoc(doc(db, 'roles', targetUid)).catch((err) => {
        const code = (err as { code?: string })?.code;
        if (code && code !== 'not-found') {
          throw err;
        }
      });
    }
    await deleteDoc(doc(db, 'users', targetUid));
  } catch (err) {
    const code = (err as { code?: string })?.code || 'unknown';
    console.error('Firestore User Delete Error:', {
      operationType: 'delete',
      path: `users/${targetUid}`,
      code,
      actorUid,
      targetUid,
    });
    throw err;
  }

  await appendAuditLog({
    actorUid,
    action: 'DELETE_USER_PROFILE',
    target: `users/${targetUid}`,
    summary: `إزالة حساب ${targetName || targetEmail || targetUid} من قائمة المستخدمين وإلغاء صلاحياته`,
  });
}

export const loginWithGoogle = async () => {
  if (isNativePlatform()) {
    const err = new Error(
      'يتطلب زر Google داخل نسخة APK/IPA المثبتة تفعيل إضافة المصادقة الأصلية وربط google-services.json؛ يمكنك الدخول فورًا الآن بالبريد الإلكتروني وكلمة المرور أو استخدام «نسيت كلمة المرور؟» لتعيين كلمة مرور لحساب Google.'
    ) as Error & { code?: string };
    err.code = 'auth/native-google-unsupported';
    throw err;
  }
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return ensureUserProfile(result.user);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
};

export const completeGoogleRedirectLogin = async (): Promise<UserProfile | null> => {
  if (isNativePlatform()) return null;
  try {
    const result = await getRedirectResult(auth);
    if (result?.user) {
      return ensureUserProfile(result.user);
    }
    return null;
  } catch {
    return null;
  }
};

export const loginWithEmail = async (email: string, password: string) => {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return ensureUserProfile(result.user);
};

async function sendVerificationEmailSafe(targetUser: User): Promise<void> {
  const settings = getAuthActionCodeSettings();
  if (settings) {
    try {
      await sendEmailVerification(targetUser, settings);
      return;
    } catch {
      // Fall back without continue URL if current domain isn't authorized yet in Firebase Console
    }
  }
  await sendEmailVerification(targetUser);
}

export const registerWithEmail = async (
  email: string,
  password: string,
  displayName: string
) => {
  const cleanName = deriveDisplayName(displayName, email);
  const result = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(result.user, { displayName: cleanName });
  await sendVerificationEmailSafe(result.user).catch(() => {});
  return ensureUserProfile(result.user, cleanName);
};

export const resendCurrentUserVerification = async () => {
  const current = auth.currentUser;
  if (!current) throw new Error('يرجى تسجيل الدخول أولًا.');
  await sendVerificationEmailSafe(current);
};

export const refreshCurrentUserProfile = async (): Promise<UserProfile | null> => {
  const current = auth.currentUser;
  if (!current) return null;
  await current.reload();
  await current.getIdToken(true).catch(() => {});
  return ensureUserProfile(current);
};

export const requestPasswordReset = async (email: string) => {
  const settings = getAuthActionCodeSettings();
  if (settings) {
    try {
      await sendPasswordResetEmail(auth, email, settings);
      return;
    } catch {
      // Fall back without continue URL if current domain isn't authorized yet
    }
  }
  await sendPasswordResetEmail(auth, email);
};

export const logoutUser = async () => {
  await signOut(auth);
};

export const deleteCurrentUserAccount = async () => {
  const current = auth.currentUser;
  if (!current) throw new Error('لا يوجد مستخدم مسجّل حاليًا.');
  const uid = current.uid;
  await deleteDoc(doc(db, 'users', uid)).catch(() => {});
  await deleteUser(current);
};

export function subscribeToRecitations(
  onData: (recitations: Recitation[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, 'recitations'), orderBy('surahNumber', 'asc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Recitation[] = [];
      snapshot.forEach((docSnap) => {
        const raw = docSnap.data() as Recitation;
        const normalizedTiming: RecitationTiming | undefined =
          raw.timing && (raw.timing.version === 2 || raw.timing.version === 3)
            ? raw.timing
            : migrateLegacyTimings(docSnap.id, raw.surahNumber, raw.verseTimings);
        list.push({
          ...raw,
          id: docSnap.id,
          timing: normalizedTiming,
        });
      });
      onData(list);
    },
    (err) => {
      console.warn('Recitations snapshot unavailable:', err.code || err.message);
      if (onError) onError(err);
    }
  );
}

export function subscribeToReciterProfile(onData: (profile: ReciterProfile) => void) {
  onData(readCachedReciterProfile());
  return onSnapshot(
    doc(db, 'settings', 'reciterProfile'),
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizeReciterProfile(snap.data() as Partial<ReciterProfile>);
        cacheReciterProfile(normalized);
        onData(normalized);
      } else {
        onData(readCachedReciterProfile());
      }
    },
    () => onData(readCachedReciterProfile())
  );
}

export async function saveReciterProfile(
  profile: ReciterProfile,
  actorUid: string
): Promise<ReciterProfile> {
  const normalized = normalizeReciterProfile(profile);
  cacheReciterProfile(normalized);
  await setDoc(doc(db, 'settings', 'reciterProfile'), normalized, { merge: true });
  await appendAuditLog({
    actorUid,
    action: 'UPDATE_RECITER_PROFILE',
    target: 'settings/reciterProfile',
    summary: `تحديث صورة وسيرة القارئ (${normalized.name})`,
  });
  return normalized;
}

export function subscribeToMakerConfig(onData: (config: AppMakerConfig) => void) {
  onData(readCachedMakerConfig());
  return onSnapshot(
    doc(db, 'appConfig', 'maker'),
    (snap) => {
      if (snap.exists()) {
        const normalized = normalizeMakerConfig(snap.data() as Partial<AppMakerConfig>);
        cacheMakerConfig(normalized);
        onData(normalized);
      } else {
        onData(readCachedMakerConfig());
      }
    },
    () => onData(readCachedMakerConfig())
  );
}

export async function saveMakerConfig(
  config: AppMakerConfig,
  actorUid: string
): Promise<void> {
  const payload = normalizeMakerConfig({
    ...config,
    updatedAt: Date.now(),
  });
  cacheMakerConfig(payload);
  await setDoc(doc(db, 'appConfig', 'maker'), payload);
  await appendAuditLog({
    actorUid,
    action: 'UPDATE_MAKER_CONFIG',
    target: 'appConfig/maker',
    summary: `تحديث بطاقة الصانع والافتتاحية (${payload.channels.length} قنوات)`,
  });
}

export async function incrementRecitationListenCount(recitationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'recitations', recitationId), {
      listenCount: increment(1),
    });
  } catch {
    // Silent if offline or rules reject
  }
}

export async function saveRecitationTimingV2(
  recitationId: string,
  timing: RecitationTiming,
  actorUid?: string
): Promise<void> {
  const version: 2 | 3 = timing.version === 3 ? 3 : 2;
  const payload: RecitationTiming = {
    ...timing,
    version,
    recitationId,
    updatedAt: Date.now(),
    updatedBy: actorUid,
  };
  await setDoc(doc(db, 'recitations', recitationId, 'timings', `v${version}`), payload);
  await updateDoc(doc(db, 'recitations', recitationId), {
    timing: payload,
    updatedAt: Date.now(),
  });
  if (actorUid) {
    await appendAuditLog({
      actorUid,
      action: version === 3 ? 'SAVE_TIMINGS_V3' : 'SAVE_TIMINGS_V2',
      target: `recitations/${recitationId}`,
      summary: `حفظ توقيتات (${payload.timingMode}) لعدد ${payload.segments.length} مقطعًا`,
    });
  }
}

export async function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): Promise<void> {
  try {
    await addDoc(collection(db, 'auditLogs'), {
      ...entry,
      timestamp: Date.now(),
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function fetchAuditLogs(maxEntries = 30): Promise<AuditLogEntry[]> {
  try {
    const q = query(
      collection(db, 'auditLogs'),
      orderBy('timestamp', 'desc'),
      limit(maxEntries)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AuditLogEntry, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function uploadAudioToStorage(
  file: Blob,
  storagePath: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  const storageRef = ref(storage, storagePath);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type || 'audio/mpeg',
  });

  return new Promise((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const pct = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(pct);
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadReciterImageToStorage(
  file: Blob,
  ext = 'webp',
  onProgress?: (percent: number) => void
): Promise<string> {
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'webp';
  const storageRef = ref(storage, `reciter/portrait-${Date.now()}.${safeExt}`);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type || `image/${safeExt}`,
  });

  return new Promise((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const pct = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(pct);
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export function subscribeToAdhanVoices(onChange: (voices: AdhanVoice[]) => void): () => void {
  const q = collection(db, 'adhanVoices');
  return onSnapshot(
    q,
    (snapshot) => {
      const cloudList: AdhanVoice[] = snapshot.docs.map((d) => {
        const data = d.data() as Omit<AdhanVoice, 'id'>;
        return {
          ...data,
          id: d.id,
        };
      });
      onChange(mergeAdhanVoices(cloudList));
    },
    () => {
      onChange(DEFAULT_ADHAN_VOICES);
    }
  );
}

export async function saveAdhanVoice(voice: AdhanVoice): Promise<void> {
  const refDoc = doc(db, 'adhanVoices', voice.id);
  const now = Date.now();
  const payload: Record<string, unknown> = {
    name: voice.name.trim().slice(0, 120),
    audioUrl: voice.audioUrl.trim().slice(0, 2048),
    category: voice.category || 'custom',
    enabled: voice.enabled !== false,
    isDefault: Boolean(voice.isDefault),
    isBuiltIn: Boolean(voice.isBuiltIn),
    updatedAt: now,
  };
  if (voice.muezzin?.trim()) payload.muezzin = voice.muezzin.trim().slice(0, 120);
  if (voice.location?.trim()) payload.location = voice.location.trim().slice(0, 160);
  if (voice.storagePath) payload.storagePath = voice.storagePath;
  if (voice.createdAt) {
    payload.createdAt = voice.createdAt;
  } else {
    payload.createdAt = now;
  }
  await setDoc(refDoc, payload, { merge: true });
}

export async function setDefaultAdhanVoiceInCloud(
  targetVoice: AdhanVoice,
  allVoices: AdhanVoice[]
): Promise<void> {
  const now = Date.now();
  const tasks: Array<Promise<void>> = [];
  for (const v of allVoices) {
    if (v.id === targetVoice.id) {
      tasks.push(saveAdhanVoice({ ...v, isDefault: true, enabled: true, updatedAt: now }));
    } else if (v.isDefault) {
      tasks.push(saveAdhanVoice({ ...v, isDefault: false, updatedAt: now }));
    }
  }
  await Promise.all(tasks);
}

export async function deleteAdhanVoice(voice: AdhanVoice): Promise<void> {
  await deleteDoc(doc(db, 'adhanVoices', voice.id));
  if (voice.storagePath) {
    try {
      await deleteObject(ref(storage, voice.storagePath));
    } catch {
      // Non-blocking if file was already removed from Storage
    }
  }
}

export async function uploadAdhanAudioToStorage(
  file: File | Blob,
  fileName: string,
  onProgress?: (percent: number) => void
): Promise<{ audioUrl: string; storagePath: string }> {
  const safeName = fileName
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'adhan.mp3';
  const storagePath = `adhan/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, storagePath);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type || 'audio/mpeg',
  });

  return new Promise((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const pct = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        onProgress?.(pct);
      },
      (err) => reject(err),
      async () => {
        try {
          const audioUrl = await getDownloadURL(uploadTask.snapshot.ref);
          resolve({ audioUrl, storagePath });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
};

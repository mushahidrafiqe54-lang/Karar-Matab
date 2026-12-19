import { UserSession } from '../types/store';

export interface StoredMemberProfile {
  name?: string;
  phone?: string;
  city?: string;
  avatarUrl?: string;
  wellnessInterests?: string[];
  memberSince?: string;
  provider?: 'google' | 'email' | 'apple' | 'phone';
}

const PROFILE_STORAGE_PREFIX = 'km_member_profile_v1_';

export const DEFAULT_WELLNESS_INTERESTS = [
  'Immunity & Stamina',
  'Digestion & Gut Care',
  'Pure Unani Herbs',
];

export const ALL_WELLNESS_INTERESTS = [
  'Immunity & Stamina',
  'Digestion & Gut Care',
  'Joint & Pain Relief',
  "Men's Vitality",
  'Pure Unani Herbs',
  'Herbal Oils & Balms',
  'Weight & Detox',
  'Sleep & Calm',
];

function formatMemberDate(isoOrDate?: string): string {
  if (isoOrDate && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(isoOrDate.trim())) {
    return isoOrDate.trim();
  }
  const d = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(d.getTime())) {
    return new Date().toLocaleDateString('en-GB');
  }
  return d.toLocaleDateString('en-GB');
}

export function readStoredMemberProfile(email?: string): StoredMemberProfile | null {
  if (typeof window === 'undefined' || !email) return null;
  try {
    const key = `${PROFILE_STORAGE_PREFIX}${email.trim().toLowerCase()}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StoredMemberProfile) : null;
  } catch {
    return null;
  }
}

export function writeStoredMemberProfile(email: string, updates: StoredMemberProfile): StoredMemberProfile {
  const cleanEmail = email.trim().toLowerCase();
  const existing = readStoredMemberProfile(cleanEmail) || {};
  const merged: StoredMemberProfile = {
    ...existing,
    ...updates,
    memberSince: existing.memberSince || updates.memberSince || formatMemberDate(),
  };
  if (typeof window !== 'undefined' && cleanEmail) {
    try {
      window.localStorage.setItem(`${PROFILE_STORAGE_PREFIX}${cleanEmail}`, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
  }
  return merged;
}

export function applySavedMemberProfile(user: UserSession): UserSession {
  const cleanEmail = user.email.trim().toLowerCase();
  const stored = readStoredMemberProfile(cleanEmail);
  const memberSince = stored?.memberSince || user.memberSince || formatMemberDate();

  // Persist initial Google photo/provider/memberSince automatically on sign-in
  const persisted = writeStoredMemberProfile(cleanEmail, {
    name: stored?.name || user.name,
    phone: stored?.phone !== undefined ? stored.phone : user.phone,
    city: stored?.city !== undefined ? stored.city : user.city || '',
    avatarUrl: stored?.avatarUrl !== undefined ? stored.avatarUrl : user.avatarUrl || '',
    wellnessInterests:
      stored?.wellnessInterests && stored.wellnessInterests.length > 0
        ? stored.wellnessInterests
        : user.wellnessInterests || DEFAULT_WELLNESS_INTERESTS,
    memberSince,
    provider: user.provider || stored?.provider || 'email',
  });

  return {
    ...user,
    name: persisted.name || user.name || cleanEmail.split('@')[0],
    phone: persisted.phone ?? user.phone ?? '',
    city: persisted.city ?? user.city ?? '',
    avatarUrl: persisted.avatarUrl || user.avatarUrl || '',
    wellnessInterests: persisted.wellnessInterests || DEFAULT_WELLNESS_INTERESTS,
    memberSince: persisted.memberSince || memberSince,
    provider: user.provider || persisted.provider || 'email',
  };
}

export function resizeImageFileToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image file.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

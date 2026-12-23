// Ötüken - player avatars: the painted portraits of the game (assets/icons/img/<pic>.webp).
// Data only (no DOM): the cloud profile stores the avatar id (the ids are older than the pictures, they stay);
// src/ui/cloud-ui.js draws them. Every account starts with defaultAvatar(uid) and can pick another one in Profil.

// [id, Turkish name, picture]
const DEFS = [
  ['crown', 'Kumandan', 'u-kumandan'], ['helm', 'Zırhlı Atlı', 'u-knight'], ['bow', 'Okçu', 'u-archer'], ['swords', 'Kılıçlı', 'u-swordsman'],
  ['shield', 'Mızraklı', 'u-spearman'], ['axe', 'Baltalı', 'u-heavyinf'], ['horse', 'Atlı', 'u-lightcav'], ['banner', 'Ağır Atlı', 'u-cuirassier'],
  ['laurel', 'Şifacı', 'u-healer'], ['ship', 'Kadın Okçu', 'u-longbow'], ['pyramid', 'Kara Kam', 'u-karakam'], ['tower', 'Atlı Okçu', 'u-atliokcu'],
  ['wolf', 'Bozkurt', 'u-bozkurt'], ['eagle', 'Tuğrul', 'u-tugrul'], ['star', 'Evren', 'u-evren'], ['gear', 'Tepegöz', 'u-tepegoz'],
];

export const AVATARS = DEFS.map(([id, name, pic]) => ({ id, name, pic }));
export const AVATAR_IDS = AVATARS.map((a) => a.id);
export const PHOTO_RE = /^ph-[a-z0-9]{12}$/;
export const isPhotoAvatar = (id) => typeof id === 'string' && PHOTO_RE.test(id);
export const isAvatar = (id) => typeof id === 'string' && (AVATAR_IDS.includes(id) || PHOTO_RE.test(id));
// the automatic avatar of a new account: picked from the profile uid (stable, spread over the set)
export function defaultAvatar(uid) {
  const s = String(uid || '');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return AVATAR_IDS[h % AVATAR_IDS.length];
}
export const avatarOf = (id, uid) => (isAvatar(id) ? id : defaultAvatar(uid));
export const avatarById = (id) => AVATARS.find((a) => a.id === id) || null;

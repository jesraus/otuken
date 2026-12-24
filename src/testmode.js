// Ötüken - local test mode (owner 2026-11-23: try the phone controls before a release). Only on this PC's own test
// server, opened as http://<this PC's LAN address>:<port>/?test from a phone on the same Wi-Fi (or localhost/?test):
// the Google sign-in (which only works on the real site) is skipped with a throwaway local profile. Never on the live
// site: a public host name never matches.
export const TEST_MODE = (() => {
  try {
    const h = location.hostname;
    const local = h === 'localhost' || h === '127.0.0.1' || /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)
      // (2026-12-13, friends test) the temporary tunnels of baslat-arkadas.bat (this PC's server, OTUKEN_NO_AUTH)
      || /\.(trycloudflare\.com|lhr\.life|localhost\.run)$/.test(h);
    return local && /[?&]test\b/.test(location.search);
  } catch (e) { return false; }
})();
// (owner 2026-12-24: it has to open on a Windows XP computer too) index.html gave this browser the old bundle: Google's sign-in cannot
// run there, so the player gives a name and plays alone; the saves stay in this browser
export const OLD_BROWSER = !TEST_MODE && typeof window !== 'undefined' && !!window.OTUKEN_ESKI;
// (owner 2026-12-25: "herkesin girebileceği bir şekilde") a temporary public site whose server runs with OTUKEN_MISAFIR=1 (it writes the
// meta tag into the page): the player only gives a name, and may join rooms; the profile and the saves stay in this browser
export const GUEST = (() => { try { const m = !TEST_MODE && !OLD_BROWSER && document.querySelector('meta[name="otuken-misafir"]'); return !!m && m.content === '1'; } catch (e) { return false; } })();
export const LOCAL_PROFILE = OLD_BROWSER || GUEST;
export const TEST_PROFILE = { name: 'Test', uid: '0000000000test00', avatar: null };

export const CHUNK_RELOAD_STORAGE_KEY = 'ridemate_chunk_reload_at';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const STALE_ASSET_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /chunkloaderror/i,
  /loading (?:css )?chunk .* failed/i,
];

/**
 * Returns true when an error comes from a stale JS/CSS asset hash after a new deploy.
 */
export function isStaleAssetError(error: unknown): boolean {
  if (!error) return false;
  const name =
    typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  const message =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : '';
  const combined = `${name} ${message}`.trim();
  if (!combined) return false;
  return STALE_ASSET_PATTERNS.some((re) => re.test(combined));
}

export interface StaleReloadOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  nowMs?: number;
  isOnline?: boolean;
  reload?: () => void;
}

/**
 * Reloads the page at most once per 15s window when online so stale Cloudflare Workers
 * chunk/CSS 404s recover transparently without ever entering a reload loop.
 */
export function attemptStaleAssetReload(options?: StaleReloadOptions): boolean {
  const isOnline =
    options?.isOnline ??
    (typeof navigator !== 'undefined' ? navigator.onLine : true);
  if (!isOnline) return false;

  const nowMs = options?.nowMs ?? Date.now();
  const storage =
    options?.storage !== undefined
      ? options.storage
      : typeof window !== 'undefined'
        ? window.sessionStorage
        : null;

  try {
    const raw = storage?.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastMs = raw ? Number(raw) : 0;
    if (Number.isFinite(lastMs) && lastMs > 0 && nowMs - lastMs < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    storage?.setItem(CHUNK_RELOAD_STORAGE_KEY, String(nowMs));
  } catch {
    // Storage unavailable (private mode) — still allow one reload attempt
  }

  const doReload =
    options?.reload ??
    (() => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    });
  doReload();
  return true;
}

/**
 * Synchronous <head> script catching stale /_next/static/* CSS/JS 404s and Vite preload errors
 * before React hydration or during client-side soft navigations after a new Cloudflare deploy.
 */
export const CHUNK_RECOVERY_INIT_SCRIPT = `(function(){var K='${CHUNK_RELOAD_STORAGE_KEY}',C=${CHUNK_RELOAD_COOLDOWN_MS};function go(){try{if(navigator.onLine===false)return;var now=Date.now(),prev=Number(sessionStorage.getItem(K)||0);if(prev&&now-prev<C)return;sessionStorage.setItem(K,String(now));window.location.reload();}catch(e){window.location.reload();}}window.addEventListener('vite:preloadError',function(e){e.preventDefault();go();});window.addEventListener('error',function(e){var t=e&&e.target;if(t&&(t.tagName==='SCRIPT'||t.tagName==='LINK')){var u=t.src||t.href||'';if(u.indexOf('/_next/static/')!==-1)go();}},true);window.addEventListener('unhandledrejection',function(e){var r=e&&e.reason;var m=typeof r==='string'?r:(r&&r.message)||'';if(/Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading (?:CSS )?chunk/i.test(m)){go();}});})();`;

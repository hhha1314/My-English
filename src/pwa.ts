import { reactive } from 'vue';

export const pwaState = reactive({
  supported: false,
  offline: false,
  updateReady: false,
  /** 离线缓存是否已就绪（已有 SW 控制页面并完成预缓存） */
  offlineReady: false,
  /** SW 注册/安装是否失败 */
  swError: false,
});

let applyingUpdate = false;

export function initOfflineWatch(): void {
  if (typeof window === 'undefined') return;
  pwaState.offline = navigator.onLine === false;
  window.addEventListener('offline', () => {
    pwaState.offline = true;
  });
  window.addEventListener('online', () => {
    pwaState.offline = false;
  });
}

export function applyAppUpdate(): void {
  if (applyingUpdate) return;
  pwaState.updateReady = false;
  applyingUpdate = true;
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  const doReload = () => {
    applyingUpdate = false;
    window.location.reload();
  };
  const reloadOnce = (() => {
    let fired = false;
    return () => {
      if (!fired) {
        fired = true;
        doReload();
      }
    };
  })();
  if (!sw || typeof sw.getRegistration !== 'function') {
    reloadOnce();
    return;
  }
  sw.getRegistration()
    .then((reg) => {
      const waiting = reg && reg.waiting;
      if (!waiting) {
        reloadOnce();
        return;
      }
      sw.addEventListener('controllerchange', () => reloadOnce(), { once: true });
      try {
        waiting.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        reloadOnce();
        return;
      }
      window.setTimeout(() => reloadOnce(), 2000);
    })
    .catch(() => reloadOnce());
}

export function registerServiceWorker(): void {
  initOfflineWatch();
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  pwaState.supported = true;
  if (!import.meta.env.PROD) return;

  const hadController = !!navigator.serviceWorker.controller;
  pwaState.offlineReady = hadController;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !applyingUpdate) pwaState.updateReady = true;
    pwaState.offlineReady = !!navigator.serviceWorker.controller;
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('sw.js')
      .then((reg) => {
        if (reg.active) pwaState.offlineReady = true;
        if (reg.waiting) pwaState.updateReady = true;
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              pwaState.updateReady = true;
            }
            if (installing.state === 'activated') pwaState.offlineReady = true;
          });
        });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
        });
      })
      .catch((err) => {
        console.warn('SW 注册失败', err);
        pwaState.swError = true;
      });
  });
}

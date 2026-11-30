/// <reference types="vite/client" />

/**
 * Production browser console & DevTools inspection lock.
 * Left transparent in local development (`import.meta.env.DEV`) for debugging.
 * Note: Authoritative gameplay validation, CSRF, and HttpOnly session checks live server-side.
 */
export function installClientSecurityLock(): void {
  try {
    // Purge legacy plain localStorage token key if present
    localStorage.removeItem('barf_pani_token');
  } catch {
    // ignore storage restriction
  }

  if (!import.meta.env.PROD || typeof window === 'undefined') {
    return;
  }

  // Neutralize console methods in production runtime
  const noop = () => undefined;
  const consoleKeys: (keyof Console)[] = [
    'log',
    'info',
    'debug',
    'warn',
    'table',
    'dir',
    'dirxml',
    'trace',
    'group',
    'groupCollapsed',
    'groupEnd',
  ];
  for (const key of consoleKeys) {
    try {
      Object.defineProperty(window.console, key, {
        value: noop,
        configurable: false,
        writable: false,
      });
    } catch {
      // ignore if locked by browser
    }
  }

  // Suppress right-click context menu outside text inputs/textareas
  window.addEventListener('contextmenu', (event) => {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
  });

  // Block common DevTools & view-source keyboard shortcuts
  window.addEventListener('keydown', (event) => {
    const key = event.key.toUpperCase();
    const isCtrlOrCmd = event.ctrlKey || event.metaKey;
    const isInspectShortcut =
      key === 'F12' ||
      (isCtrlOrCmd && event.shiftKey && (key === 'I' || key === 'J' || key === 'C')) ||
      (isCtrlOrCmd && key === 'U');

    if (isInspectShortcut) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
}

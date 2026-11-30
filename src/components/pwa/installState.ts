interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type StandaloneNavigator = Navigator & { standalone?: boolean };
type InstallState = { prompt: BeforeInstallPromptEvent | null; installed: boolean; standalone: boolean; ios: boolean };

let state: InstallState = { prompt: null, installed: false, standalone: false, ios: false };
let initialized = false;
const listeners = new Set<() => void>();

function update(patch: Partial<InstallState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function initPWAInstall() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  const nav = window.navigator as StandaloneNavigator;
  const standalone = window.matchMedia('(display-mode: standalone)');
  const isStandalone = standalone.matches || nav.standalone === true;
  update({
    installed: isStandalone,
    standalone: isStandalone,
    ios: /iphone|ipad|ipod/i.test(nav.userAgent) || (/macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1)
  });
  standalone.addEventListener('change', (event) => {
    if (event.matches) update({ installed: true, standalone: true, prompt: null });
  });
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    update({ prompt: event as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => update({ installed: true, prompt: null }));
}

export function subscribePWAInstall(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function getPWAInstallState() {
  return state;
}

export async function promptPWAInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const prompt = state.prompt;
  if (!prompt) return 'unavailable';
  update({ prompt: null });
  await prompt.prompt();
  return (await prompt.userChoice).outcome;
}

import { useEffect, useSyncExternalStore } from 'react';
import { getPWAInstallState, initPWAInstall, promptPWAInstall, subscribePWAInstall } from './installState';

const serverState = { prompt: null, installed: false, standalone: false, ios: false };

export function usePWAInstall() {
  const state = useSyncExternalStore(subscribePWAInstall, getPWAInstallState, () => serverState);
  useEffect(() => { initPWAInstall(); }, []);
  return {
    isInstallable: Boolean(state.prompt),
    isInstalled: state.installed,
    isStandalone: state.standalone,
    isIOS: state.ios,
    install: promptPWAInstall
  };
}

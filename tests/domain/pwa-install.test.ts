import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PWAInstallButton } from '../../src/components/pwa/PWAInstallButton';

async function setup() {
  vi.resetModules();
  const browser = new EventTarget();
  const media = new EventTarget();
  Object.assign(media, { matches: false });
  Object.assign(browser, {
    navigator: { userAgent: 'Android Chrome', maxTouchPoints: 5 },
    matchMedia: () => media
  });
  vi.stubGlobal('window', browser);
  return { browser, install: await import('../../src/components/pwa/installState') };
}

function installEvent(outcome: 'accepted' | 'dismissed', prompt = vi.fn().mockResolvedValue(undefined)) {
  return Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome, platform: 'web' })
  });
}

describe('pemasangan AMS Mobile', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('menangkap prompt sebelum komponen profil dipasang dan menunggu konfirmasi appinstalled', async () => {
    const { browser, install } = await setup();
    install.initPWAInstall();
    const event = installEvent('accepted');
    browser.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(install.getPWAInstallState().prompt).toBe(event);
    expect(await install.promptPWAInstall()).toBe('accepted');
    expect(event.prompt).toHaveBeenCalledOnce();
    expect(install.getPWAInstallState().installed).toBe(false);
    browser.dispatchEvent(new Event('appinstalled'));
    expect(install.getPWAInstallState()).toMatchObject({ installed: true, standalone: false, prompt: null });
  });

  it('tidak memakai ulang prompt yang dibatalkan atau gagal', async () => {
    const { browser, install } = await setup();
    install.initPWAInstall();
    browser.dispatchEvent(installEvent('dismissed'));
    expect(await install.promptPWAInstall()).toBe('dismissed');
    expect(await install.promptPWAInstall()).toBe('unavailable');
    browser.dispatchEvent(installEvent('accepted', vi.fn().mockRejectedValue(new Error('browser gagal'))));
    await expect(install.promptPWAInstall()).rejects.toThrow('browser gagal');
    expect(install.getPWAInstallState().prompt).toBeNull();
  });

  it('menampilkan panduan mobile saat browser tidak memberikan prompt', () => {
    const html = renderToStaticMarkup(createElement(PWAInstallButton, { mobile: true }));
    expect(html).toContain('Cara memasang di ponsel');
    expect(html).not.toContain('AMS Mobile dibuka sebagai aplikasi');
  });
});

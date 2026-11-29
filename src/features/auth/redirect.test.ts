import { Platform } from 'react-native';

import { authRedirectUrl } from '@/features/auth/redirect';

const originalOS = Platform.OS;
const originalLocation = Object.getOwnPropertyDescriptor(globalThis.window, 'location');

function setOS(os: typeof Platform.OS) {
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
}

function setOrigin(origin: string) {
  Object.defineProperty(globalThis.window, 'location', {
    value: { origin },
    configurable: true,
  });
}

afterEach(() => {
  setOS(originalOS);
  if (originalLocation) {
    Object.defineProperty(globalThis.window, 'location', originalLocation);
  } else {
    delete (globalThis.window as { location?: unknown }).location;
  }
});

describe('authRedirectUrl', () => {
  it('Web では、今の origin のトップに戻す', () => {
    setOS('web');
    setOrigin('https://pr-12-x-clone.example.workers.dev');
    expect(authRedirectUrl()).toBe('https://pr-12-x-clone.example.workers.dev/');
  });

  it('Web では、渡したパスを origin に付ける', () => {
    setOS('web');
    setOrigin('http://localhost:8081');
    expect(authRedirectUrl('/reset-password')).toBe('http://localhost:8081/reset-password');
  });

  it.each(['ios', 'android'] as const)('%s では渡さない (Site URL に戻る)', (os) => {
    setOS(os);
    setOrigin('http://localhost:8081');
    expect(authRedirectUrl()).toBeUndefined();
  });
});

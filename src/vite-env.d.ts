/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface WakeLockSentinel extends EventTarget {
  readonly released: boolean;
  readonly type: 'screen';
  release(): Promise<void>;
}

interface WakeLock {
  request(type: 'screen'): Promise<WakeLockSentinel>;
}

interface WindowEventMap {
  'evalmatrix:persist-failed': CustomEvent<{ operation: string; quotaExceeded: boolean }>;
  'evalmatrix:persist-ok': CustomEvent<{ operation: string }>;
  'evalmatrix:publish-credentials-changed': Event;
}

interface Navigator {
  readonly wakeLock?: WakeLock;
}

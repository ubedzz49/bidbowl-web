/// <reference types="vite/client" />
declare const __PLATFORM__: 'web' | 'native' | 'crazygames';

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
  /** public website address, used in invite links from the Android app */
  readonly VITE_PUBLIC_URL?: string;
}

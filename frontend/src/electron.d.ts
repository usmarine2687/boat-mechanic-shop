import type { AppUpdateState, ShopInfo } from './types';

export {};

declare global {
  interface Window {
    appConfig?: {
      getShopInfo?: () => Promise<ShopInfo>;
      isShopInfoConfigured?: () => Promise<boolean>;
      setShopInfo?: (shopInfo: ShopInfo) => Promise<ShopInfo>;
    };
    appUpdates?: {
      getState?: () => Promise<AppUpdateState>;
      downloadAndInstall?: () => Promise<AppUpdateState>;
      onStateChanged?: (callback: (state: AppUpdateState) => void) => () => void;
    };
    windowControls?: {
      minimize?: () => Promise<unknown>;
      maximize?: () => Promise<unknown>;
      close?: () => Promise<unknown>;
    };
  }
}

export interface ShopInfo {
  name: string;
  address: string;
  phone: string;
  email: string;
}

export interface AppUpdateState {
  availableVersion: string | null;
  downloading: boolean;
  downloadProgress: number;
  error: string | null;
}

export interface NormalizedTab {
  id: number;
  windowId: number;
  index: number;
  url?: string;
  title?: string;
  favIconUrl?: string;
  active: boolean;
  pinned: boolean;
  audible: boolean;
  incognito: boolean;
  discarded: boolean;
  lastAccessed?: number;
}

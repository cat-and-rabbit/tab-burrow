export type ExtensionPageName = 'archive';

export interface ExtensionPageTab {
  id?: number;
  windowId?: number;
}

export interface ExtensionPageTabsApi {
  query(queryInfo: { url: string }): Promise<ExtensionPageTab[]>;
  update(tabId: number, updateProperties: { active: true }): Promise<unknown>;
  create(createProperties: { url: string; active: true }): Promise<unknown>;
}

export interface ExtensionPageWindowsApi {
  update(windowId: number, updateInfo: { focused: true }): Promise<unknown>;
}

export interface OpenExtensionPageOptions {
  getUrl?: (path: string) => string;
  tabsApi?: ExtensionPageTabsApi;
  windowsApi?: ExtensionPageWindowsApi;
}

export interface OpenExtensionPageResult {
  action: 'activated-existing-tab' | 'created-new-tab';
  url: string;
  tabId?: number;
  windowId?: number;
}

const EXTENSION_PAGE_PATHS: Record<ExtensionPageName, string> = {
  archive: 'archive.html'
};

export interface ExtensionRuntimeOptionsApi {
  openOptionsPage(): Promise<void> | void;
}

export async function openOptionsPage(
  runtimeApi: ExtensionRuntimeOptionsApi = chrome.runtime
): Promise<void> {
  await runtimeApi.openOptionsPage();
}

export async function openExtensionPage(
  pageName: ExtensionPageName,
  options: OpenExtensionPageOptions = {}
): Promise<OpenExtensionPageResult> {
  const path = EXTENSION_PAGE_PATHS[pageName];
  const url = options.getUrl ? options.getUrl(path) : chrome.runtime.getURL(path);
  const tabsApi = options.tabsApi ?? chrome.tabs;
  const windowsApi = options.windowsApi ?? chrome.windows;
  const existingTabs = await tabsApi.query({ url });
  const existingTab = existingTabs.find((tab) => isFiniteNumber(tab.id));

  if (existingTab?.id !== undefined) {
    await tabsApi.update(existingTab.id, { active: true });

    if (isFiniteNumber(existingTab.windowId)) {
      await focusWindowIfPossible(windowsApi, existingTab.windowId);
    }

    return {
      action: 'activated-existing-tab',
      url,
      tabId: existingTab.id,
      windowId: existingTab.windowId
    };
  }

  await tabsApi.create({ url, active: true });

  return {
    action: 'created-new-tab',
    url
  };
}

async function focusWindowIfPossible(
  windowsApi: ExtensionPageWindowsApi | undefined,
  windowId: number
): Promise<void> {
  try {
    await windowsApi?.update(windowId, { focused: true });
  } catch {
    // Activating the tab is the required behavior; window focus can fail on some platforms.
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

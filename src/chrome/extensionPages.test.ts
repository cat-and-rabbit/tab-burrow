import { describe, expect, it, vi } from 'vitest';
import {
  openExtensionPage,
  type ExtensionPageTabsApi,
  type ExtensionPageWindowsApi
} from './extensionPages';

describe('openExtensionPage', () => {
  it('activates an existing archive tab instead of creating a duplicate', async () => {
    const tabsApi = fakeTabsApi([{ id: 10, windowId: 2 }]);
    const windowsApi = fakeWindowsApi();

    const result = await openExtensionPage('archive', {
      getUrl,
      tabsApi,
      windowsApi
    });

    expect(result).toEqual({
      action: 'activated-existing-tab',
      url: 'chrome-extension://extension-id/archive.html',
      tabId: 10,
      windowId: 2
    });
    expect(tabsApi.query).toHaveBeenCalledWith({
      url: 'chrome-extension://extension-id/archive.html'
    });
    expect(tabsApi.update).toHaveBeenCalledWith(10, { active: true });
    expect(windowsApi.update).toHaveBeenCalledWith(2, { focused: true });
    expect(tabsApi.create).not.toHaveBeenCalled();
  });

  it('activates an existing options tab instead of creating a duplicate', async () => {
    const tabsApi = fakeTabsApi([{ id: 20, windowId: 3 }]);

    await openExtensionPage('options', {
      getUrl,
      tabsApi,
      windowsApi: fakeWindowsApi()
    });

    expect(tabsApi.query).toHaveBeenCalledWith({
      url: 'chrome-extension://extension-id/options.html'
    });
    expect(tabsApi.update).toHaveBeenCalledWith(20, { active: true });
    expect(tabsApi.create).not.toHaveBeenCalled();
  });

  it('creates a new tab when the extension page is not already open', async () => {
    const tabsApi = fakeTabsApi([]);

    const result = await openExtensionPage('archive', {
      getUrl,
      tabsApi,
      windowsApi: fakeWindowsApi()
    });

    expect(result).toEqual({
      action: 'created-new-tab',
      url: 'chrome-extension://extension-id/archive.html'
    });
    expect(tabsApi.update).not.toHaveBeenCalled();
    expect(tabsApi.create).toHaveBeenCalledWith({
      url: 'chrome-extension://extension-id/archive.html',
      active: true
    });
  });

  it('does not create a duplicate if window focus fails after tab activation', async () => {
    const tabsApi = fakeTabsApi([{ id: 10, windowId: 2 }]);
    const windowsApi = fakeWindowsApi();
    vi.mocked(windowsApi.update).mockRejectedValue(new Error('focus failed'));

    const result = await openExtensionPage('archive', {
      getUrl,
      tabsApi,
      windowsApi
    });

    expect(result.action).toBe('activated-existing-tab');
    expect(tabsApi.update).toHaveBeenCalledWith(10, { active: true });
    expect(tabsApi.create).not.toHaveBeenCalled();
  });
});

function getUrl(path: string): string {
  return `chrome-extension://extension-id/${path}`;
}

function fakeTabsApi(
  existingTabs: Array<{ id?: number; windowId?: number }>
): ExtensionPageTabsApi {
  return {
    query: vi.fn(async () => existingTabs),
    update: vi.fn(async () => undefined),
    create: vi.fn(async () => undefined)
  };
}

function fakeWindowsApi(): ExtensionPageWindowsApi {
  return {
    update: vi.fn(async () => undefined)
  };
}

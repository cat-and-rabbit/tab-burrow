# Security and Privacy

## Privacy position

This extension handles sensitive browsing metadata. It must be designed as a local-only tool.

The public Chrome Web Store privacy policy lives in `docs/PRIVACY_POLICY.md`
and should be published with GitHub Pages before distribution.

## Data collected

MVP archive records may store:

- URL
- Page title
- Favicon URL
- Last viewed time
- Archived time
- Original tab/window/index metadata
- Restore timestamp

Archive search may also store local search tokens derived from the same archive
metadata: archive group title, archived tab title, URL, and hostname. These
tokens are browsing metadata and must stay in `chrome.storage.local`.

MVP must not store:

- Page body text
- Form inputs
- Cookies
- Screenshots
- User account identifiers from pages
- Analytics identifiers

## Network policy

- Do not send archive data to any server.
- Do not add analytics.
- Do not add telemetry.
- Do not fetch remote configuration.

## Data export and import

Archive export writes the locally stored archive groups to a JSON file the user
downloads; archive import reads a JSON file the user selects. Both are local
file operations with no network access. The export file contains the same
archive metadata already stored locally (tab URL, title, favicon URL,
timestamps, and original tab/window/index metadata). Once exported, the file is
under the user's control; the extension does not upload it anywhere.

The toolbar stale-tab badge and the Archive page last-run summary display counts
derived from existing local data only and introduce no new data collection and
no new permissions (the action badge does not require a permission).

## Permission policy

Use the minimum permissions needed.

MVP permissions:

```json
{
  "permissions": ["tabs", "storage", "alarms", "unlimitedStorage"]
}
```

`unlimitedStorage` is included because archive records are durable local user
data and the extension is designed for long-running use. This permission is
paired with compact metadata, split-key archive storage, and user-controlled
deletion or pruning. It must not be used to justify storing page content or
unrelated browsing data.

Do not add broad `host_permissions` for the MVP.

## Why `tabs` permission is needed

The extension needs to read URL/title/favicon metadata and close selected tabs.
Without tab metadata, the extension cannot safely decide what is eligible for
archive-before-close cleanup.

## Incognito policy

Do not process incognito tabs by default.

If incognito support is ever added:

- It must be opt-in.
- It must have separate clear wording.
- It should not mix incognito archive records with normal records unless the user explicitly accepts it.

## Archive-before-close policy

This is mandatory.

```text
Save archive group
  ↓ if successful
Close tabs
```

Never reverse this order.

## User control

- Manual cleanup requires explicit user action.
- Scheduled cleanup is disabled by default.
- User can exclude domains.
- User can delete archive data.
- User can restore archived tabs.
- User can opt in to removing successfully restored records from Archive.
- User should have a visible way to limit or prune archive retention before
  archive history can grow without bound.
- Archive search should use only local archive metadata and must not send
  search queries or results outside the extension.

## Known limitations

The MVP does not inspect page content. Therefore it cannot reliably know whether a page contains unsaved form input.

To detect unsaved form input, the extension would need content scripts and broader permissions. That is intentionally out of scope for the MVP.

## Implementation review checklist

Reviewed on 2026-06-07 for the current MVP implementation.

- Manifest permissions are limited to `tabs`, `storage`, `alarms`, and
  `unlimitedStorage`.
- The manifest action does not declare `default_popup`; the service worker
  configures a runtime popup only when `manualPreviewRequired` is enabled.
- The manifest does not declare `host_permissions`, `content_scripts`, or `externally_connectable`.
- Production source does not use `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket`, or `EventSource`.
- Production source does not include analytics or telemetry integrations.
- Archive records are created from tab metadata only: URL, title, favicon URL, last viewed time, archived time, and original tab/window/index metadata.
- Archive records do not include page body text, form inputs, cookies, screenshots, or analytics identifiers.
- Archive search metadata is derived only from already-stored local archive
  metadata and does not include page content.
- Public privacy policy exists at `docs/PRIVACY_POLICY.md` and states local-only storage with no external transmission.
- Protected tabs are covered by tests for active, pinned, audible, and incognito tabs.
- Archive-before-close ordering is covered by tests that assert storage write happens before tab removal.
- Archive save failure is covered by tests that assert no tab removal is attempted.
- Close-time safety revalidation is covered by tests that assert protected tabs are not removed after archive storage.
- Scheduled cleanup is disabled by default and exits before tab query when disabled.
- Archive deletion is covered by tests for group deletion, item deletion, and final-item deletion.
- Restore-time archive removal is opt-in and covered by tests that keep failed restore records stored.
- Archive storage uses a split-key design with a compact index and has
  retention/pruning tests for long-running scheduled cleanup safety.

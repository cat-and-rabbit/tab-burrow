# Chrome Web Store — Submission Package

Everything you paste into the Chrome Web Store Developer Dashboard for the first
publication of **Tab Burrow**, plus a pre-submission checklist. This file is the
single source of truth for the store listing text so it can be reviewed in git.

> Status note: the extension build, manifest, icons, i18n, and hosted privacy
> policy are ready. The **only hard blocker** to completing the listing is that
> no store screenshots exist yet (see "Visual assets"). Everything else below is
> copy you paste into the dashboard.

---

## 1. Basics

| Field | Value |
| --- | --- |
| Extension name | Tab Burrow |
| Primary category | **Productivity** (alternative: *Workflow & Planning*) |
| Default language | English (United States) |
| Additional locale | Japanese — add a localized listing (the JA copy below) |
| Privacy policy URL | https://cat-and-rabbit.github.io/tab-burrow/privacy-policy/ (verified live, HTTP 200) |
| Homepage / support | https://github.com/cat-and-rabbit/tab-burrow (and `/issues`) |

---

## 2. Short description (≤ 132 chars — this is the manifest `description`)

The shipped manifest description doubles as the store short description. The
current string states the mechanism but not the two differentiators (time-based
selection + optional scheduling). Recommended replacements (both within 132):

**EN (current, 68 chars):**
> Archive stale tabs into local extension storage before closing them.

**EN (recommended, 112 chars):**
> One click archives the tabs you haven't viewed in hours — saved locally to restore anytime. Optional auto-cleanup.

**JA (current):**
> 一定時間見ていないタブをローカルのアーカイブに保存してから閉じる拡張機能です。

**JA (recommended):**
> 一定時間見ていないタブをワンクリックでアーカイブして整理。ローカル保存でいつでも復元でき、定期自動クリーンアップにも対応。

> To apply: edit `src/i18n/en.json` / `src/i18n/ja.json` (`extensionDescription`),
> then `npm run build` (regenerates `public/_locales`).

---

## 3. Detailed description (store listing body, ≤ 16,000 chars)

### EN

```
Tab Burrow clears the tabs you've stopped using — without losing them.

Unlike "save all my tabs" tools, Tab Burrow targets tabs by AGE: it looks at how
long it has been since you last viewed each tab and archives only the ones that
have gone stale. One left-click on the toolbar icon archives every stale tab
into local storage and closes it. Nothing is sent anywhere — your tabs are saved
on your own device and can be restored at any time.

WHY TAB BURROW
• One gesture. Click the icon, the clutter is gone, the rest of your tabs stay.
• Time-based, not manual. You set "stale = not viewed for N hours"; Tab Burrow
  finds them for you.
• Optional automatic cleanup. Turn on a schedule and it keeps things tidy on its
  own — no need to remember.
• Always reversible. Every tab is archived BEFORE it is closed. Restore one tab,
  or a whole group, whenever you want.
• Private by design. 100% local. No accounts, no servers, no analytics, no
  tracking.

SAFE BY DEFAULT
Tab Burrow never touches the tab you're using, pinned tabs, tabs playing audio,
incognito tabs, or the last remaining tab in a window. It only acts on ordinary
http/https tabs that have actually gone stale.

HOW IT WORKS
1. Set how many hours of "not viewed" counts as stale (default 72).
2. Left-click the toolbar icon (or enable a cleanup schedule).
3. Stale tabs are archived locally, then closed, and the Archive page opens.
4. Restore individual tabs or whole groups any time. Search your archive by
   title, URL, or hostname. Delete what you no longer need.

Want a confirmation step before anything closes? Turn on "Preview before manual
cleanup" in Options to see the candidate list first.

PERMISSIONS
Tab Burrow asks only for what it needs to do this one job — read tab metadata to
find stale tabs, close them, and store the archive locally. It requests no host
permissions and reads no page content. See the privacy policy for details.

This project is independent and is not affiliated with OneTab.
```

### JA

```
Tab Burrow は、使わなくなったタブを「失わずに」片付ける拡張機能です。

「開いているタブを全部保存する」タイプのツールとは違い、Tab Burrow はタブを
“経過時間”で選びます。各タブを最後に見てからどれくらい経ったかを見て、古く
なったタブだけをアーカイブします。ツールバーのアイコンを左クリックするだけで、
古いタブをローカルに保存して閉じます。データはどこにも送信されず、すべて自分
の端末に保存され、いつでも復元できます。

Tab Burrow を選ぶ理由
・ワンクリック。アイコンを押すだけで散らかったタブが片付き、使うタブは残ります。
・手動ではなく時間ベース。「N時間見ていない＝古い」と決めれば、あとは自動で検出。
・定期自動クリーンアップ（任意）。スケジュールをオンにすれば、意識しなくても整理。
・必ず元に戻せる。閉じる“前”に必ずアーカイブ。1件でもグループ単位でも復元可能。
・プライバシー重視の設計。100%ローカル。アカウント・サーバー・解析・追跡なし。

デフォルトで安全
使用中のタブ、ピン留めタブ、音声再生中のタブ、シークレットタブ、ウィンドウ最後
の1枚は決して閉じません。実際に古くなった通常の http/https タブだけが対象です。

使い方
1. 「何時間見ていなければ古いか」を設定（既定は72時間）。
2. ツールバーアイコンを左クリック（または定期クリーンアップを有効化）。
3. 古いタブをローカルに保存してから閉じ、アーカイブページが開きます。
4. 個別タブもグループもいつでも復元。タイトル・URL・ホスト名で検索、不要なもの
   は削除できます。

閉じる前に確認したい場合は、オプションの「手動クリーンアップの前にプレビューを
表示」をオンにすると候補一覧を先に確認できます。

権限について
Tab Burrow は、この1つの目的に必要な権限だけを要求します（古いタブを見つける
ためのタブ情報の読み取り、タブを閉じる、アーカイブをローカル保存）。ホスト権限
は要求せず、ページの中身は一切読みません。詳細はプライバシーポリシーをご覧
ください。

本プロジェクトは独立しており、OneTab とは関係ありません。
```

---

## 4. Single purpose (policy statement reviewers assess)

> Tab Burrow archives browser tabs that the user has not viewed for a
> user-configured number of hours into the extension's local storage, then
> closes those tabs and lets the user restore them later. Every feature (stale
> detection, archive, restore, search, optional scheduled cleanup) serves this
> single purpose.

---

## 5. Permission justifications

Keep these on hand; reviewers may ask why each permission is needed. (Chrome
auto-generates the user-facing permission warnings from the manifest; none of
these four require a special written-justification form, but `tabs` commonly
draws scrutiny.)

| Permission | Justification |
| --- | --- |
| `tabs` | Read each open tab's URL, title, favicon, and `lastAccessed` time across all windows to determine which tabs are stale, and close tabs after they are archived. `activeTab` is insufficient — it exposes only the focused tab and no `lastAccessed` for background tabs. |
| `storage` | Save user settings and archived tab records to `chrome.storage.local`. |
| `alarms` | Run the optional, user-enabled scheduled cleanup at the configured interval. |
| `unlimitedStorage` | Let the local archive grow beyond Chrome's default ~10 MB quota for long-running use, paired with user-configurable retention/group limits and user-controlled deletion. Never used to store page content. |

No `host_permissions`, no `content_scripts`, no remote code.

---

## 6. Privacy practices tab (data disclosures + certifications)

**Does this item collect or use data?** It stores data locally only and
transmits nothing. In the data-use disclosures, declare the locally-stored data
honestly (Web history / website content category — tab URLs & titles), and state
that data is **not transmitted off-device**.

Stored locally (never sent anywhere):
- Tab URL, title, favicon URL
- Chrome's `lastAccessed` time, archive time, restore time
- Original tab/window/index metadata (restore context)
- Local search-index tokens derived from the above (title/URL/hostname)
- A last-run summary (counts only — no URLs/titles)

**Certifications (check all three):**
- ✅ I do not sell or transfer user data to third parties (outside approved use cases)
- ✅ I do not use or transfer user data for purposes unrelated to my item's single purpose
- ✅ I do not use or transfer user data to determine creditworthiness or for lending

**Are you using remote code?** **No.** All JavaScript is bundled in the package
(`dist/`); there is no `fetch`/`XHR`/`eval`/remote import in production code
(verified — see `docs/SECURITY_PRIVACY.md`).

**Privacy policy URL:** https://cat-and-rabbit.github.io/tab-burrow/privacy-policy/

---

## 7. Visual assets

| Asset | Spec | Required? | Status |
| --- | --- | --- | --- |
| Store icon | 128×128 PNG | Yes | ✅ `public/icons/icon-128.png` |
| Screenshot(s) | 1280×800 or 640×400 PNG/JPEG, 1–5 | **Yes (min 1)** | ❌ **MISSING — submission blocker** |
| Small promo tile | 440×280 PNG | No (featuring only) | ❌ missing (optional) |
| Marquee promo | 1400×560 PNG | No | ❌ missing (optional) |

**Screenshot shot-list (capture at 1280×800, store under `docs/store-assets/`):**
1. **Archive page** with a few restored-able groups (the core payoff). Use a
   browser window sized so `archive.html` fills the frame.
2. **Options page** showing the stale-threshold + scheduled-cleanup settings
   (sells the time-based / automatic differentiator).
3. **Preview popup** mid-flow (enable "Preview before manual cleanup") composited
   over a cluttered window, to show the one-click candidate list.
4. (Optional) A "before" cluttered tab strip vs "after" — the value story.

If marketing to JA users, upload JA-localized screenshots in the JA listing too.

---

## 8. Packaging the upload artifact

The store wants a `.zip` whose **top level contains `manifest.json`** (not a
nested `dist/` folder). There is currently no package script; run:

```sh
npm run build
cd dist && zip -r ../tab-burrow-1.0.0.zip . && cd ..
```

Optionally add to `package.json` scripts:
`"package": "npm run build && cd dist && zip -r ../tab-burrow-$npm_package_version.zip ."`

---

## 9. Pre-submission checklist

- [ ] **Capture ≥1 screenshot (1280×800)** — the only hard blocker.
- [ ] Paste detailed description (EN) + create JA localized listing.
- [ ] (Recommended) Update short description copy in `src/i18n` and rebuild.
- [ ] Set category = Productivity, default language = English.
- [ ] Enter privacy policy URL (verified live).
- [ ] Complete the Privacy practices tab + all 3 certifications + "remote code: No".
- [ ] Build + zip `dist/` (manifest.json at zip root) and upload.
- [ ] Confirm version `1.0.0` matches in `manifest.json` and `package.json`. ✅
- [ ] (Optional) 440×280 promo tile for featuring eligibility.

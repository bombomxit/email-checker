# Gmail Local-First Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a runnable Chrome/Edge MV3 extension with a React dashboard, local account registry, mock Gmail adapter, and production-shaped contracts ready for Gmail OAuth/API integration.

**Architecture:** Extension-first React/TypeScript. MV3 service worker owns scheduling and background commands. IndexedDB stores local account/mail data. Gmail access is behind a typed adapter, with a deterministic mock adapter used until OAuth client configuration exists. The dashboard and popup share domain services and UI primitives.

**Tech Stack:** Bun, Vite, React, TypeScript, Manifest V3, Dexie, Vitest, Testing Library, ESLint, Prettier.

---

## Scope boundary

This plan delivers a working local vertical slice. It includes account management, unified inbox UI, thread view, search/filter, mark read/unread, archive, star, local persistence, mock sync, notification settings, and extension build. Live Gmail OAuth and Gmail API calls are implemented behind interfaces with configuration gates and explicit test doubles. No server, billing, or deploy is added.

## File map

- `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc`, `.gitignore`
- `public/manifest.json`, `public/icons/*`
- `src/shared/types.ts`, `src/shared/constants.ts`, `src/shared/result.ts`
- `src/storage/db.ts`, `src/storage/repositories.ts`
- `src/gmail/gmail-adapter.ts`, `src/gmail/mock-gmail-adapter.ts`, `src/gmail/gmail-errors.ts`
- `src/accounts/account-service.ts`
- `src/sync/sync-service.ts`, `src/sync/backoff.ts`
- `src/actions/mail-actions.ts`
- `src/notifications/notification-settings.ts`
- `src/background/service-worker.ts`
- `src/ui/app/App.tsx`, `src/ui/app/app.css`
- `src/ui/components/*`
- `src/ui/dashboard/DashboardPage.tsx`
- `src/ui/popup/PopupPage.tsx`
- `src/ui/settings/SettingsPage.tsx`
- `src/ui/main.tsx`, `src/ui/popup.tsx`, `src/ui/settings.tsx`
- `src/test/setup.ts`, `src/**/*.test.ts`, `tests/smoke/build.test.ts`

## Task 1: Bootstrap the MV3 React workspace

**Files:** create the root config files listed in the file map and minimal entrypoints.

- [ ] **Step 1: Write package manifest and scripts**

```json
{
  "name": "gmail-local-first-extension",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "eslint .",
    "format": "prettier --write ."
  },
  "dependencies": {
    "@vitejs/plugin-react": "latest",
    "dexie": "latest",
    "react": "latest",
    "react-dom": "latest",
    "vite": "latest"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "latest",
    "@testing-library/react": "latest",
    "@testing-library/user-event": "latest",
    "@types/chrome": "latest",
    "@types/react": "latest",
    "@types/react-dom": "latest",
    "@vitejs/plugin-react": "latest",
    "eslint": "latest",
    "jsdom": "latest",
    "prettier": "latest",
    "typescript": "latest",
    "vitest": "latest"
  }
}
```

- [ ] **Step 2: Add TypeScript/Vite/test configuration**

Use strict TypeScript, React JSX, `src` alias, jsdom test environment, and a Vite build with three HTML entrypoints: dashboard, popup, settings. Keep the service worker as a separate TypeScript entry emitted as `background.js`.

- [ ] **Step 3: Add manifest and placeholder icons**

`public/manifest.json` must declare Manifest V3, `storage`, `alarms`, and `notifications` permissions, `background.service_worker` as `background.js`, `action.default_popup` as `popup.html`, and extension pages for dashboard/settings. Do not request Gmail host permissions yet because the mock adapter does not need them.

- [ ] **Step 4: Add a build smoke test and run it**

Run `bun install && bun test && bun run build`. Expected output includes a successful Vitest run and `dist/manifest.json`, `dist/popup.html`, `dist/index.html`, and `dist/settings.html`.

## Task 2: Freeze shared domain contracts and local persistence

**Files:** `src/shared/types.ts`, `src/shared/constants.ts`, `src/shared/result.ts`, `src/storage/db.ts`, `src/storage/repositories.ts`, unit tests.

- [ ] **Step 1: Write failing type/repository tests**

Cover account creation, thread/message persistence, unread count, deterministic ordering, and deletion by account.

- [ ] **Step 2: Define the shared types**

```ts
export type AccountStatus = 'connected' | 'syncing' | 'needs_reauth' | 'offline' | 'error';
export interface Account { id: string; email: string; displayName: string; avatarUrl?: string; color: string; status: AccountStatus; unreadCount: number; lastSyncedAt?: number; }
export interface GmailLabel { id: string; accountId: string; name: string; color?: string; }
export interface GmailMessage { id: string; accountId: string; threadId: string; from: string; to: string[]; subject: string; snippet: string; bodyText: string; bodyHtml?: string; receivedAt: number; isRead: boolean; isStarred: boolean; labelIds: string[]; }
export interface GmailThread { id: string; accountId: string; subject: string; messageIds: string[]; lastMessageAt: number; unreadCount: number; }
export interface SyncState { accountId: string; historyId?: string; cursor?: string; status: AccountStatus; lastAttemptAt?: number; lastSuccessAt?: number; errorMessage?: string; }
export type MailAction = 'markRead' | 'markUnread' | 'archive' | 'trash' | 'star' | 'unstar';
```

- [ ] **Step 3: Implement Dexie schema and repositories**

Use separate tables for `accounts`, `labels`, `messages`, `threads`, and `syncStates`. Add compound indexes on `[accountId+receivedAt]`, `[accountId+isRead]`, and `[accountId+threadId]`. Repository methods must be account-scoped by construction.

- [ ] **Step 4: Run repository tests**

Run `bun test src/storage`. Expected result: all persistence tests pass in fake IndexedDB/jsdom.

## Task 3: Add mock Gmail adapter and account service

**Files:** `src/gmail/gmail-adapter.ts`, `src/gmail/mock-gmail-adapter.ts`, `src/accounts/account-service.ts`, tests.

- [ ] **Step 1: Define the adapter contract**

```ts
export interface GmailAdapter {
  getProfile(): Promise<{ email: string; displayName: string }>;
  listThreads(input: { pageToken?: string; query?: string }): Promise<{ threads: GmailThread[]; messages: GmailMessage[]; nextPageToken?: string; historyId?: string }>;
  applyAction(input: { messageIds: string[]; action: MailAction }): Promise<void>;
}
```

- [ ] **Step 2: Implement deterministic mock data**

Create three accounts and at least twelve messages across accounts. The mock adapter must support pagination, search query matching on sender/subject/snippet, and every `MailAction`.

- [ ] **Step 3: Implement account service**

Provide `listAccounts`, `addMockAccount`, `removeAccount`, `setAccountStatus`, and `getAccountUnreadCount`. Account removal deletes all account-scoped messages, threads, labels, and sync state in one transaction.

- [ ] **Step 4: Test account isolation**

Prove that removing or mutating account A cannot affect account B. Run `bun test src/accounts src/gmail`.

## Task 4: Implement sync, backoff, and mail actions

**Files:** `src/sync/backoff.ts`, `src/sync/sync-service.ts`, `src/actions/mail-actions.ts`, tests.

- [ ] **Step 1: Test backoff and sync isolation**

Test retry delays, retry cap, successful sync cursor persistence, and one-account failure leaving other accounts successful.

- [ ] **Step 2: Implement sync service**

`syncAccount(accountId, adapter)` paginates adapter results, upserts messages/threads, recalculates unread count, persists `historyId`, and updates status. `syncAll` runs a bounded concurrency queue of two accounts at a time.

- [ ] **Step 3: Implement mail actions**

Actions call the adapter, then update local records only after adapter success. Bulk actions return `{ succeededIds, failed: [{ id, message }] }`. Do not permanently delete messages in this slice.

- [ ] **Step 4: Run action/sync tests**

Run `bun test src/sync src/actions`. Expected result: all tests pass, including a failed-account case.

## Task 5: Add MV3 background worker and notification settings

**Files:** `src/background/service-worker.ts`, `src/notifications/notification-settings.ts`, tests.

- [ ] **Step 1: Implement scheduler**

Register `chrome.alarms.create('gmail-sync', { periodInMinutes: 5 })`, run `syncAll` on alarm, and guard duplicate jobs with an in-memory lock plus persisted `lastAttemptAt`.

- [ ] **Step 2: Implement notification settings**

Persist enabled accounts, quiet hours, sound enabled, and grouping preference in `chrome.storage.local`. The mock notification path must call `chrome.notifications.create` only for newly observed unread messages.

- [ ] **Step 3: Test service-worker guards with Chrome API mocks**

Verify alarm registration, duplicate suppression, and quiet-hours behavior using a mocked `chrome` object. Run `bun test src/background src/notifications`.

## Task 6: Build shared UI shell and dashboard

**Files:** `src/ui/app/App.tsx`, `src/ui/app/app.css`, `src/ui/components/*`, `src/ui/dashboard/DashboardPage.tsx`, `src/ui/main.tsx`.

- [ ] **Step 1: Write component tests for account rows, thread rows, toolbar actions, and empty/error states**

Use accessible roles and labels. Cover unified inbox, account filter, unread filter, search, selection, mark read, archive, and star.

- [ ] **Step 2: Implement UI primitives**

Create `AccountRow`, `ThreadRow`, `Sidebar`, `Toolbar`, `EmptyState`, `SyncStatus`, and `Toast`. Keep all Gmail operations behind service hooks, never direct API calls.

- [ ] **Step 3: Implement dashboard flow**

Render sidebar accounts and system views, unified thread list, search/filter controls, selected-thread bulk toolbar, and thread detail pane. Use CSS variables for account colors and responsive breakpoints.

- [ ] **Step 4: Run UI tests and build**

Run `bun test src/ui && bun run build`. Expected result: tests pass and all extension pages are emitted.

## Task 7: Add popup, settings, local data controls, and HTML sanitization

**Files:** `src/ui/popup/PopupPage.tsx`, `src/ui/settings/SettingsPage.tsx`, `src/ui/popup.tsx`, `src/ui/settings.tsx`, `src/ui/components/SafeEmailBody.tsx`, tests.

- [ ] **Step 1: Implement popup**

Show account rows, total unread count, refresh, open dashboard, and mock add-account action. Keep the popup usable at 360px width.

- [ ] **Step 2: Implement settings**

Add notification preferences, sync interval display, per-account remove/re-auth placeholder, export JSON, import JSON with schema validation, clear account cache, and clear all local data with confirmation.

- [ ] **Step 3: Sanitize email HTML**

Render plain text by default. For HTML, allow safe formatting tags and links after sanitization. Remove scripts, event handlers, forms, iframes, and executable URLs. Add malicious fixture tests.

- [ ] **Step 4: Run settings/security tests**

Run `bun test src/ui/settings src/ui/components`. Expected result: import validation and sanitizer tests pass.

## Task 8: Add Gmail OAuth/API adapter behind configuration

**Files:** `src/gmail/google-gmail-adapter.ts`, `src/gmail/google-auth.ts`, `src/gmail/gmail-errors.ts`, `src/accounts/account-service.ts`, tests, `.env.example`.

- [ ] **Step 1: Define configuration gate**

Require `VITE_GOOGLE_CLIENT_ID` and an extension ID before enabling live OAuth. When missing, UI stays on mock mode and explains the configuration state.

- [ ] **Step 2: Implement OAuth flow**

Use `chrome.identity.launchWebAuthFlow` with the extension redirect URL. Store only token metadata needed by the adapter in extension-local storage, never log tokens, and expose revoke/remove methods.

- [ ] **Step 3: Implement Gmail API normalization**

Implement profile lookup, paginated thread/message fetch, label mapping, action endpoints, `historyId` persistence, HTTP error mapping, 401 re-auth state, 403 scope state, 429/5xx backoff state.

- [ ] **Step 4: Test with fetch mocks**

Cover pagination, multipart body extraction, HTML/text fallback, action endpoints, and errors. Run `bun test src/gmail`.

## Task 9: Verification, load harness, and documentation

**Files:** `tests/load/sync-load.test.ts`, `tests/smoke/extension-build.test.ts`, `README.md`, `.env.example`.

- [ ] **Step 1: Add 10/20/100-account load fixtures**

Measure sync completion, request count, unread aggregation, and memory-safe bounded concurrency using the mock adapter.

- [ ] **Step 2: Add extension build smoke checks**

Verify manifest service worker, popup, dashboard, settings, and no missing asset references in `dist`.

- [ ] **Step 3: Document local setup and OAuth setup**

Explain `bun install`, `bun run dev`, `bun run build`, loading `dist` as unpacked extension, mock mode, Google OAuth client setup, redirect URL format, permissions, and local data deletion.

- [ ] **Step 4: Run the complete verification suite**

```bash
bun test
bun run lint
bun run build
```

Expected result: all tests pass, lint exits 0, and `dist/manifest.json` plus all three HTML entrypoints exist.

## Self-review

- Spec coverage: account manager, unified inbox, thread view, search/filter, mail actions, polling scheduler, notifications, local security, HTML sanitization, load testing, and future OAuth/backend seams are covered by Tasks 2–9.
- Placeholder scan: no `TBD`, `TODO`, or unspecified implementation steps are used in the plan.
- Type consistency: `AccountStatus`, `GmailMessage`, `GmailThread`, `SyncState`, `MailAction`, and `GmailAdapter` are defined before consumers.
- Repo constraint: the directory is not a Git repository, so commit steps are intentionally omitted. No `git init` is performed automatically.

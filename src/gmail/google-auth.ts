import { GmailAdapterError } from './gmail-errors';
import { gmailFetch } from './gmail-http';
import { withLock } from '@/shared/lock';

const TOKEN_KEY = 'googleOAuthTokens';
const OAUTH_LOCK = 'google-oauth';
const RENEW_AHEAD_MS = 5 * 60_000;
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';
const PROFILE_SCOPE = 'https://www.googleapis.com/auth/userinfo.profile';
const BASE_SCOPES = [GMAIL_SCOPE, 'https://www.googleapis.com/auth/userinfo.email'];

export type StoredToken = { accessToken: string; expiresAt: number; profileGranted?: boolean };
type TokenMap = Record<string, StoredToken>;

const sameEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function readTokens(): Promise<TokenMap> {
  const storage = globalThis.chrome?.storage?.local;
  if (!storage) return {};
  return ((await storage.get(TOKEN_KEY))[TOKEN_KEY] as TokenMap | undefined) ?? {};
}

async function updateTokens(change: (tokens: TokenMap) => void): Promise<void> {
  await withLock('google-token-store', async () => {
    const tokens = await readTokens();
    change(tokens);
    await globalThis.chrome?.storage?.local?.set({ [TOKEN_KEY]: tokens });
  });
}

export const saveToken = (accountId: string, token: StoredToken) => updateTokens((tokens) => { tokens[accountId] = token; });

/** Chỉ quyền ảnh là có thể thiếu, ở hộp thư kết nối từ bản cũ. Thiếu quyền Gmail thì đã không kết nối được. */
export const hasProfileAccess = async (accountId: string) => (await readTokens())[accountId]?.profileGranted === true;

function buildAuthUrl(redirectUri: string, prompt: string | undefined, loginHint: string | undefined, requestProfile: boolean): string {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  if (!clientId) throw new GmailAdapterError('VITE_GOOGLE_CLIENT_ID is not configured', 'oauth_not_configured');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: [...BASE_SCOPES, ...(requestProfile ? ['openid', PROFILE_SCOPE] : [])].join(' '),
    ...(prompt ? { prompt } : {}),
    ...(loginHint ? { login_hint: loginHint } : {}),
  }).toString();
  return url.toString();
}

export function parseRedirect(redirectUrl: string): StoredToken {
  const url = new URL(redirectUrl);
  const params = new URLSearchParams(url.hash.slice(1) || url.search);
  const error = params.get('error');
  if (error === 'access_denied') throw new GmailAdapterError('Google OAuth was denied', 'oauth_cancelled');
  if (error && /required/.test(error)) throw new GmailAdapterError('Account needs Google re-authentication', 'needs_reauth');
  const accessToken = params.get('access_token');
  if (error || !accessToken) throw new GmailAdapterError(`Google OAuth lỗi: ${error ?? 'không có access token'}`, 'oauth_invalid_response');
  const scope = params.get('scope');
  if (scope && !scope.split(' ').includes(GMAIL_SCOPE)) throw new GmailAdapterError('Gmail scope was not granted', 'scope_denied');
  const grantedScopes = scope?.split(' ') ?? [];
  const profileGranted = grantedScopes.includes(PROFILE_SCOPE) || grantedScopes.includes('profile');
  return { accessToken, expiresAt: Date.now() + Number(params.get('expires_in') ?? 3600) * 1000, profileGranted };
}

async function launch(options: { interactive: boolean; prompt?: string; loginHint?: string; requestProfile: boolean }): Promise<{ email: string; token: StoredToken }> {
  const identity = globalThis.chrome?.identity;
  if (!identity?.launchWebAuthFlow) throw new GmailAdapterError('Chrome identity API is unavailable', 'identity_unavailable');
  const url = buildAuthUrl(identity.getRedirectURL(), options.prompt, options.loginHint, options.requestProfile);
  let redirect: string | undefined;
  try {
    redirect = await identity.launchWebAuthFlow(options.interactive
      ? { url, interactive: true }
      : { url, interactive: false, abortOnLoadForNonInteractive: false, timeoutMsForNonInteractive: 10_000 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/interaction required/i.test(message)) throw new GmailAdapterError(message, 'needs_reauth');
    if (/did not approve/i.test(message)) throw new GmailAdapterError(message, 'oauth_cancelled');
    throw new GmailAdapterError(message, 'oauth_launch_failed');
  }
  if (!redirect) throw new GmailAdapterError('Google OAuth was cancelled', 'oauth_cancelled');
  const token = parseRedirect(redirect);
  const profile = await gmailFetch<{ emailAddress: string }>(token.accessToken, '/profile');
  return { email: profile.emailAddress, token };
}

/** Mở cửa sổ Google. Truyền email khi kết nối lại một tài khoản đã có. */
export async function authorizeGoogle(email?: string): Promise<{ email: string; token: StoredToken }> {
  try {
    const result = await withLock(OAUTH_LOCK, () => launch({ interactive: true, prompt: email ? undefined : 'select_account', loginHint: email, requestProfile: true }), 12_000);
    if (email && !sameEmail(result.email, email)) throw new GmailAdapterError(`Đã chọn ${result.email}, cần chọn ${email}`, 'account_mismatch');
    return result;
  } catch (error) {
    if (error instanceof DOMException) throw new GmailAdapterError('Google sign-in is already in progress', 'oauth_in_progress');
    throw error;
  }
}

/**
 * Access token của implicit flow sống khoảng 1 giờ và không có refresh token,
 * nên khi hết hạn phải xin token mới ngầm bằng prompt=none. Mỗi tài khoản một khóa riêng,
 * nếu dùng chung thì các hộp thư phải chờ nhau, và chờ cả cửa sổ đăng nhập đang mở.
 */
export async function getAccessToken(accountId: string, email: string, rejectedToken?: string): Promise<string> {
  const readValid = async () => {
    const token = (await readTokens())[accountId];
    return token && token.expiresAt > Date.now() + 60_000 && token.accessToken !== rejectedToken ? token.accessToken : undefined;
  };
  const cached = await readValid();
  if (cached) return cached;
  return withLock(`${OAUTH_LOCK}:${accountId}`, async () => {
    const renewedElsewhere = await readValid();
    if (renewedElsewhere) return renewedElsewhere;
    const previousToken = (await readTokens())[accountId];
    const result = await launch({ interactive: false, prompt: 'none', loginHint: email, requestProfile: previousToken?.profileGranted === true });
    if (!sameEmail(result.email, email)) throw new GmailAdapterError('Google returned another account', 'needs_reauth');
    await saveToken(accountId, result.token);
    return result.token.accessToken;
  });
}

/** Xin sẵn token mới khi token cũ còn dùng được, để lúc người dùng bấm không phải chờ. */
export async function renewExpiringToken(accountId: string, email: string): Promise<void> {
  const token = (await readTokens())[accountId];
  const left = (token?.expiresAt ?? 0) - Date.now();
  if (token && left > 0 && left < RENEW_AHEAD_MS) await getAccessToken(accountId, email, token.accessToken);
}

export async function revokeGoogle(accountId: string): Promise<void> {
  const token = (await readTokens())[accountId];
  await updateTokens((tokens) => { delete tokens[accountId]; });
  if (token && token.expiresAt > Date.now()) {
    await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: token.accessToken }) });
  }
}

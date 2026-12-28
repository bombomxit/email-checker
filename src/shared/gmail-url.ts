const gmailUrl = (email: string, params: Record<string, string> = {}) => `https://mail.google.com/mail/u/?${new URLSearchParams({ authuser: email, ...params })}`;

export const gmailThreadUrl = (email: string, threadId: string) => `${gmailUrl(email)}#all/${threadId}`;
export const gmailComposeUrl = (email: string) => gmailUrl(email, { view: 'cm', fs: '1', tf: '1' });

/** Trang thêm Test users của app OAuth. Phần đầu của client ID là số project. */
export function oauthAudienceUrl(): string {
  const project = /^\d+/.exec(import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined ?? '')?.[0];
  return `https://console.cloud.google.com/auth/audience${project ? `?project=${project}` : ''}`;
}

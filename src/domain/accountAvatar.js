export function avatarGradientClass(identity = '') {
  let hash = 0;
  for (const character of String(identity)) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `avatar-gradient-${hash % 8}`;
}

export function googleAvatarUrl(user) {
  if (!user) return null;
  const googleIdentity = user.identities?.find(identity => identity.provider === 'google');
  const hasGoogle = googleIdentity || user.app_metadata?.provider === 'google' || user.app_metadata?.providers?.includes('google');
  if (!hasGoogle) return null;
  const identityData = googleIdentity?.identity_data;
  const metadata = user.user_metadata;
  for (const candidate of [identityData?.avatar_url, identityData?.picture, metadata?.avatar_url, metadata?.picture]) {
    if (typeof candidate !== 'string') continue;
    try {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && /(^|\.)googleusercontent\.com$/i.test(url.hostname)) return url.toString();
    } catch { /* Try the next provider image field. */ }
  }
  return null;
}

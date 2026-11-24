import test from 'node:test';
import assert from 'node:assert/strict';
import { avatarGradientClass, googleAvatarUrl } from './accountAvatar.js';

test('the same account ID always selects the same gradient', () => {
  const id = 'dev:12345678-1234-4123-8123-123456789abc';
  assert.equal(avatarGradientClass(id), 'avatar-gradient-0');
  assert.equal(avatarGradientClass('dev:12345678-1234-4123-8123-123456789abd'), 'avatar-gradient-1');
});

test('Google photo requires a Google identity and secure Google-hosted URL', () => {
  const user = {
    identities: [{ provider: 'google', identity_data: { picture: 'https://lh3.googleusercontent.com/avatar' } }],
    app_metadata: { providers: ['google'] },
  };
  assert.equal(googleAvatarUrl(user), 'https://lh3.googleusercontent.com/avatar');
  assert.equal(googleAvatarUrl({ ...user, identities: [], app_metadata: { provider: 'apple' } }), null);
  assert.equal(googleAvatarUrl({ ...user, identities: [{ provider: 'google', identity_data: { picture: 'https://googleusercontent.com.evil.example/avatar' } }] }), null);
  assert.equal(googleAvatarUrl({ ...user, identities: [{ provider: 'google', identity_data: { picture: 'http://lh3.googleusercontent.com/avatar' } }] }), null);
});

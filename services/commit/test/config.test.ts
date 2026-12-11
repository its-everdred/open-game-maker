import { describe, expect, it } from 'vitest';

import { loadCommitConfig } from '../src/config.js';
import { parseRepository } from '../src/platform-repo.js';

describe('parseRepository', () => {
  it('accepts one fixed owner/repository pair', () => {
    expect(parseRepository('its-everdred/open-game-maker-2000')).toEqual({
      owner: 'its-everdred',
      name: 'open-game-maker-2000',
    });
  });

  it.each(['repo', 'owner/repo/extra', '/repo', 'owner/../repo', 'owner/..'])('rejects %s', (value) => {
    expect(() => parseRepository(value)).toThrow('OGM_PLATFORM_ISSUE_REPO');
  });
});

describe('loadCommitConfig', () => {
  const base = {
    OGM_COMMIT_PORT: '4301',
    OGM_COMMIT_SERVICE_TOKEN: 'c'.repeat(32),
    OGM_INTERNAL_TOKEN: 'i'.repeat(32),
    OGM_DATA_DIR: '/var/lib/ogm',
    OGM_API_INTERNAL_URL: 'http://127.0.0.1:4300',
    OGM_PLATFORM_ISSUE_REPO: 'platform/issues',
    GITHUB_APP_ID: '123',
    GITHUB_APP_PRIVATE_KEY_PATH: '/run/ogm/app.pem',
    OGM_BUILDER_BOT_LOGIN: 'ogm-builder',
  };

  it('defaults the blocklist under the data directory and leaves webhooks optional', () => {
    expect(loadCommitConfig(base)).toMatchObject({
      internalToken: 'i'.repeat(32),
      blocklistFile: '/var/lib/ogm/blocklist.txt',
      catalogueBlocklistRequired: false,
      githubWebhookSecret: undefined,
    });
  });

  it('accepts explicit blocklist and webhook settings', () => {
    expect(
      loadCommitConfig({
        ...base,
        OGM_BLOCKLIST_FILE: '/srv/ogm/blocked.txt',
        OGM_CATALOGUE_BLOCKLIST_REQUIRED: 'true',
        OGM_GITHUB_WEBHOOK_SECRET: 'w'.repeat(32),
      }),
    ).toMatchObject({
      blocklistFile: '/srv/ogm/blocked.txt',
      catalogueBlocklistRequired: true,
      githubWebhookSecret: 'w'.repeat(32),
    });
  });

  it('leaves the OAuth client optional so an App without user authorization still starts', () => {
    expect(loadCommitConfig(base)).toMatchObject({ githubClientId: undefined, githubClientSecret: undefined });
  });

  it('reads the OAuth client id and secret the ownership proof exchanges codes with', () => {
    expect(
      loadCommitConfig({
        ...base,
        GITHUB_APP_CLIENT_ID: 'Iv1.0123456789abcdef',
        GITHUB_APP_CLIENT_SECRET: 's'.repeat(32),
      }),
    ).toMatchObject({ githubClientId: 'Iv1.0123456789abcdef', githubClientSecret: 's'.repeat(32) });
  });
});

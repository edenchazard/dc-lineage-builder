import { fetch, setup } from '@nuxt/test-utils/e2e';
import { describe, expect, it } from 'vitest';

const configuredBaseURL = process.env.NUXT_APP_BASE_URL ?? '/';
const baseURL = configuredBaseURL.endsWith('/')
  ? configuredBaseURL
  : `${configuredBaseURL}/`;

describe('lineage API HTTP contract', async () => {
  await setup();

  it('returns a structured 404 when no lineage is provided', async () => {
    const response = await fetch(`${baseURL}api/lineage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      errors: [{ type: 'error', message: 'Not found' }],
    });
  });
});

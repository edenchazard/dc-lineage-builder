import { fetch, setup } from '@nuxt/test-utils/e2e';
import { describe, expect, it, test } from 'vitest';

const configuredBaseURL = process.env.NUXT_APP_BASE_URL ?? '/';
const baseURL = configuredBaseURL.endsWith('/')
  ? configuredBaseURL
  : `${configuredBaseURL}/`;

describe('/api/lineage', async () => {
  await setup();

  it('404 when no lineage is provided', async () => {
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

  test.each([
    {
      label: 'invalid code',
      lineage: {
        code: '!!',
        name: 'Test',
        breed: 'Albino',
        gender: 'm',
        display: 0,
        parents: {},
      },
    },
    {
      label: 'invalid name',
      lineage: {
        code: 'abc1',
        name: '-bad-',
        breed: 'Albino',
        gender: 'm',
        display: 0,
        parents: {},
      },
    },
    {
      label: 'unknown breed',
      lineage: {
        code: 'abc1',
        name: 'Test',
        breed: 'Not A Real Breed',
        gender: 'm',
        display: 0,
        parents: {},
      },
    },
    {
      label: 'invalid gender',
      lineage: {
        code: 'abc1',
        name: 'Test',
        breed: 'Albino',
        gender: 'x',
        display: 0,
        parents: {},
      },
    },
  ])('rejects invalid lineage ($label)', async ({ lineage }) => {
    const response = await fetch(`${baseURL}api/lineage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ lineage }),
    });

    expect(response.status).toBe(422);
    const body = (await response.json()) as { errors: unknown };
    expect(Array.isArray(body.errors)).toBe(true);
    expect(body.errors).not.toHaveLength(0);
  });

});

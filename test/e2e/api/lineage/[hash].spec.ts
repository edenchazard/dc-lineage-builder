import { fetch, setup } from '@nuxt/test-utils/e2e';
import { describe, expect, it, } from 'vitest';

const configuredBaseURL = process.env.NUXT_APP_BASE_URL ?? '/';
const baseURL = configuredBaseURL.endsWith('/')
  ? configuredBaseURL
  : `${configuredBaseURL}/`;


describe('/api/lineage/[hash]', async () => {
  await setup();

  it('returns the correct json when the hash is provided', async () => {
    const lineage = {
      code: 'abc1',
      name: 'Test',
      breed: 'Albino',
      gender: 'm',
      display: 0,
      parents: {},
    };

    const createResponse = await fetch(`${baseURL}api/lineage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ lineage }),
    });

    expect(createResponse.status).toBe(201);
    const { hash } = (await createResponse.json()) as { hash: string };

    const response = await fetch(`${baseURL}api/lineage/${hash}`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ lineage });
  });

  it("404 if the hash wasn't found on the server", async () => {
    const response = await fetch(
      `${baseURL}api/lineage/a1c6b9e0fa6157dd694525fcdb0be99e14110174`,
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      errors: [{ type: 'error', message: 'Not found' }],
    });
  });
});

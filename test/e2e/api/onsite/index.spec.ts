import { fetch, setup } from '@nuxt/test-utils/e2e';
import { afterEach, describe, expect, it, vi } from 'vitest';

const configuredBaseURL = process.env.NUXT_APP_BASE_URL ?? '/';
const baseURL = configuredBaseURL.endsWith('/')
  ? configuredBaseURL
  : `${configuredBaseURL}/`;

const mocks = vi.hoisted(() => ({
  checkDragonsMatchGender: vi.fn(),
  getDataForPair: vi.fn(),
}));

vi.mock('../../../../server/utils/onsite.js', async () => ({
  ...(await vi.importActual('../../../server/utils/onsite.js')),
  checkDragonsMatchGender: mocks.checkDragonsMatchGender,
  getDataForPair: mocks.getDataForPair,
}));

const pair = {
  male: { code: '0COCk', html: '<li><p></p></li>', gen: 3 },
  female: { code: 'BbOOB', html: '<li><p></p></li>', gen: 3 },
};

describe('/api/onsite', async () => {
  await setup();

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns pair data for valid male/female codes', async () => {
    mocks.checkDragonsMatchGender.mockResolvedValue([
      { code: '0COCk', correct: true },
      { code: 'BbOOB', correct: true },
    ]);
    mocks.getDataForPair.mockResolvedValue(pair);

    const response = await fetch(`${baseURL}api/onsite`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ male: '0COCk', female: 'BbOOB' }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      errors: [],
      ...pair,
    });
  });

  it('warns when dragons are the wrong gender', async () => {
    mocks.checkDragonsMatchGender.mockResolvedValue([
      { code: '0COCk', correct: false },
      { code: 'BbOOB', correct: true },
    ]);
    mocks.getDataForPair.mockResolvedValue(pair);

    const response = await fetch(`${baseURL}api/onsite`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ male: '0COCk', female: 'BbOOB' }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ...pair,
      errors: [
        { type: 'warning', message: '0COCk is not the correct gender.' },
      ],
    });
  });

  it("404s when a dragon can't be found", async () => {
    const { OnsiteDragonNotFoundError } = await import(
      '../../../../server/utils/onsite.js'
    );

    mocks.checkDragonsMatchGender.mockResolvedValue([
      { code: '0COCk', correct: null },
      { code: 'BbOOB', correct: true },
    ]);
    mocks.getDataForPair.mockRejectedValue(new OnsiteDragonNotFoundError('0COCk'));

    const response = await fetch(`${baseURL}api/onsite`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ male: '0COCk', female: 'BbOOB' }),
    });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      errors: [
        {
          type: 'error',
          message:
            "The dragon 0COCk could not be found. If you're sure it exists, then it may be hidden.",
        },
      ],
    });
  });

  it('fails validation for invalid codes', async () => {
    const response = await fetch(`${baseURL}api/onsite`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ male: 'nope!!', female: 'also bad' }),
    });

    expect(response.status).toBe(422);
    const body = (await response.json()) as { errors: unknown };
    expect(Array.isArray(body.errors)).toBe(true);
    expect(body.errors).not.toHaveLength(0);
  });
});

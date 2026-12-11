import { fetch, setup } from '@nuxt/test-utils/e2e';
import { afterEach, describe, expect, it, vi } from 'vitest';

const configuredBaseURL = process.env.NUXT_APP_BASE_URL ?? '/';
const baseURL = configuredBaseURL.endsWith('/')
  ? configuredBaseURL
  : `${configuredBaseURL}/`;

const mocks = vi.hoisted(() => ({
  grabHTML: vi.fn(),
  getDragonCodesFromHTML: vi.fn(),
  dragCaveFetch: vi.fn(),
}));

vi.mock('../../../../server/utils/onsite.js', async () => ({
  ...(await vi.importActual('../../../../server/utils/onsite.js')),
  grabHTML: mocks.grabHTML,
  getDragonCodesFromHTML: mocks.getDragonCodesFromHTML,
}));

vi.mock('../../../../server/utils/dcApiFetch.js', async () => ({
  ...(await vi.importActual('../../../../server/utils/dcApiFetch.js')),
  dragCaveFetch: mocks.dragCaveFetch,
}));

describe('/api/onsite/inbred', async () => {
  await setup();

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('fails validation when codes are missing/invalid', async () => {
    const missing = await fetch(`${baseURL}api/onsite/inbred`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(missing.status).toBe(422);

    const invalid = await fetch(`${baseURL}api/onsite/inbred`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ codes: ['bad!!'] }),
    });
    expect(invalid.status).toBe(422);
  });

  it('returns checks with cross-dragon and self inbreeding problems', async () => {
    // Two checked dragons share ancestor "anc1" (cross problem) and "self1"
    // appears twice in AAAaa's own ancestry (self problem).
    const ancestry: Record<string, string[]> = {
      AAAaa: ['anc1', 'self1', 'self1'],
      BBBbb: ['anc1', 'uniq1'],
    };
    const htmlByCode: Record<string, string> = {
      AAAaa: '<h:AAAaa>',
      BBBbb: '<h:BBBbb>',
    };

    mocks.grabHTML.mockImplementation(async (code: string) => ({
      code,
      html: htmlByCode[code],
      gen: 1,
    }));
    mocks.getDragonCodesFromHTML.mockImplementation(
      (html: string) => ancestry[html.replace('<h:', '').replace('>', '')] ?? [],
    );

    const apiFetch = vi.fn().mockResolvedValue({
      errors: [],
      data: { hasNextPage: false, endCursor: null },
      dragons: {
        anc1: { id: 'anc1', name: 'Shared Ancestor', gender: 'Female' },
        self1: { id: 'self1', name: 'Repeated Ancestor', gender: 'Male' },
        uniq1: { id: 'uniq1', name: 'Unique Ancestor', gender: 'Male' },
        AAAaa: { id: 'AAAaa', name: 'Dragon A', gender: 'Male' },
        BBBbb: { id: 'BBBbb', name: 'Dragon B', gender: 'Female' },
      },
    });
    mocks.dragCaveFetch.mockReturnValue(apiFetch);

    const response = await fetch(`${baseURL}api/onsite/inbred`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ codes: ['AAAaa', 'BBBbb'] }),
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      checks: [
        {
          code: 'AAAaa',
          name: 'Dragon A',
          problems: [
            { code: 'anc1', name: 'Shared Ancestor', conflicts: ['BBBbb'] },
          ],
          selfProblems: [{ code: 'self1', name: 'Repeated Ancestor' }],
          failed: 0,
        },
        {
          code: 'BBBbb',
          name: 'Dragon B',
          problems: [
            { code: 'anc1', name: 'Shared Ancestor', conflicts: ['AAAaa'] },
          ],
          selfProblems: [],
          failed: 0,
        },
      ],
    });

    // Single bulk lookup for the (deduped) ancestor set.
    expect(apiFetch).toHaveBeenCalledOnce();
    expect(mocks.grabHTML).toHaveBeenCalledTimes(2);
  });

  it('counts unresolved dragons as failed', async () => {
    mocks.grabHTML.mockResolvedValue({ code: 'AAAaa', html: '<h>', gen: 1 });
    mocks.getDragonCodesFromHTML.mockReturnValue(['miss1']);

    const apiFetch = vi.fn().mockResolvedValue({
      errors: [],
      data: { hasNextPage: false, endCursor: null },
      dragons: {
        AAAaa: { id: 'AAAaa', name: 'Dragon A', gender: 'Male' },
        // miss1 intentionally absent
      },
    });
    mocks.dragCaveFetch.mockReturnValue(apiFetch);

    const response = await fetch(`${baseURL}api/onsite/inbred`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ codes: ['AAAaa'] }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { checks: Array<Record<string, unknown>> };
    expect(body.checks[0]).toMatchObject({
      code: 'AAAaa',
      failed: 1,
      problems: [],
      selfProblems: [],
    });
  });
});

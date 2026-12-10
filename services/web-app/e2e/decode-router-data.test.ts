import { describe, expect, test } from 'bun:test';
import { decodeRouterDataResponse, findObjectsWithId } from './decode-router-data';

describe('decodeRouterDataResponse', () => {
  test('decodes turbo single-fetch arrays with nested submission rows', () => {
    const body = JSON.stringify([
      { _1: 2 },
      'loaderData',
      { _3: 4 },
      'routes/app_.submissions_.$submissionId',
      { _5: 6 },
      'submission',
      { _7: 8, _9: 10, _11: 12 },
      'id',
      'sub-abc',
      'overallScore',
      80,
      'releasedAt',
      null,
    ]);

    const loaderData = decodeRouterDataResponse(body) as Record<string, unknown>;
    const routeData = loaderData['routes/app_.submissions_.$submissionId'] as Record<
      string,
      unknown
    >;
    const submission = routeData.submission as Record<string, unknown>;

    expect(submission.id).toBe('sub-abc');
    expect(submission.overallScore).toBe(80);
    expect(submission.releasedAt).toBeNull();
    expect(findObjectsWithId(loaderData, 'sub-abc')).toHaveLength(1);
  });

  test('resolves numeric refs for submission arrays on document routes', () => {
    const body = JSON.stringify([
      { _1: 2 },
      'loaderData',
      { _3: 4 },
      'routes/app_.documents_.$id',
      { _5: 7 },
      'submissions',
      'unused',
      [8],
      { _9: 10, _11: 12 },
      'id',
      'doc-sub-1',
      'gradedAt',
      null,
    ]);

    const loaderData = decodeRouterDataResponse(body) as Record<string, unknown>;
    const route = loaderData['routes/app_.documents_.$id'] as Record<
      string,
      unknown
    >;
    const topList = route.submissions as Record<string, unknown>[];

    expect(Array.isArray(topList)).toBe(true);
    expect(topList[0]!.id).toBe('doc-sub-1');
    expect(topList[0]!.gradedAt).toBeNull();
  });

  test('keeps a literal number even when its value matches an object slot', () => {
    // React Router writes numbers literally. A score of 4 must stay 4, not
    // become line[4], even though line[4] is an object (regression: an E2E
    // read overallScore 80 as [] once line[80] held an empty array).
    const body = JSON.stringify([
      { _1: 2 },
      'loaderData',
      { _3: 4 },
      'routes/app_.submissions_.$submissionId',
      { _5: 6 },
      'submission',
      { _7: 8, _9: 10 },
      'id',
      'sub-xyz',
      'overallScore',
      4,
    ]);

    const loaderData = decodeRouterDataResponse(body) as Record<string, unknown>;
    const routeData = loaderData['routes/app_.submissions_.$submissionId'] as Record<
      string,
      unknown
    >;
    const submission = routeData.submission as Record<string, unknown>;

    expect(submission.id).toBe('sub-xyz');
    expect(submission.overallScore).toBe(4);
  });
});

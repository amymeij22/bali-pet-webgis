import { describe, expect, test, vi } from 'vitest';

// Minimal chainable query builder mock for supabase-js style calls
function makeSupabaseMock(result: { data: any; error: any }) {
  const q: any = {};
  const methods = [
    'from',
    'select',
    'eq',
    'order',
    'range',
    'limit',
    'maybeSingle',
    'single',
    'upsert',
    'update',
    'rpc',
  ];
  for (const m of methods) {
    q[m] = vi.fn(() => q);
  }
  // for non-terminal chains (select/order/etc) we treat call as returning {data,error}
  q.then = undefined;
  q.__result = result;

  // Allow awaiting the chain by providing a "then" at the end when used as a promise-like.
  // (We won't rely on this; we call the explicit terminal methods above.)
  return q;
}

const hoisted = vi.hoisted(() => ({
  mockQuery: makeSupabaseMock({ data: null, error: null }),
}));

vi.mock('@/lib/supabaseClient', () => ({
  supabase: hoisted.mockQuery,
}));

// after mock
import {
  getLatestBatch,
  getForecastTimes,
  getDestinationsWithVillage,
  getAllForecastsForBatch,
  savePushSubscription,
  removePushSubscription,
} from '@/data/supabaseQueries';

describe('supabaseQueries (production data layer)', () => {
  test('getLatestBatch returns null when no data', async () => {
    hoisted.mockQuery.maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const res = await getLatestBatch();
    expect(res).toBeNull();
    expect(hoisted.mockQuery.from).toHaveBeenCalledWith('forecast_batches');
  });

  test('getForecastTimes returns unique ordered times', async () => {
    // this function awaits the chain result of order()
    hoisted.mockQuery.order.mockImplementationOnce(async () => ({
      data: [{ forecast_time: 't1' }, { forecast_time: 't1' }, { forecast_time: 't2' }],
      error: null,
    }));

    const times = await getForecastTimes('b1');
    expect(times).toEqual(['t1', 't2']);
  });

  test('getDestinationsWithVillage maps nested village metadata', async () => {
    hoisted.mockQuery.order.mockImplementationOnce(async () => ({
      data: [
        {
          id: 'd1',
          village_id: 'v1',
          destination_name: 'A',
          image_url: null,
          latitude: null,
          longitude: null,
          sea_level_height: null,
          created_at: 'c',
          updated_at: 'u',
          villages: { village_name: 'V', kdepum_code: 'K', regencies: { name: 'R' }, districts: { name: 'D' } },
        },
      ],
      error: null,
    }));

    const rows = await getDestinationsWithVillage();
    expect(rows[0]?.village_name).toBe('V');
    expect(rows[0]?.kdepum_code).toBe('K');
    expect(rows[0]?.regency).toBe('R');
    expect(rows[0]?.district).toBe('D');
  });

  test('getAllForecastsForBatch returns array across paginated ranges', async () => {
    const page1 = Array.from({ length: 1000 }, (_, i) => ({ id: `f-${i}` }));
    const page2 = [{ id: 'f-1000' }];
    hoisted.mockQuery.range
      .mockImplementationOnce(async () => ({ data: page1, error: null }))
      .mockImplementationOnce(async () => ({ data: page2, error: null }));

    const rows = await getAllForecastsForBatch('b1');
    expect(rows.length).toBe(1001);
    expect(hoisted.mockQuery.range).toHaveBeenNthCalledWith(1, 0, 999);
    expect(hoisted.mockQuery.range).toHaveBeenNthCalledWith(2, 1000, 1999);
  });

  test('savePushSubscription and removePushSubscription use RPC and handle errors', async () => {
    hoisted.mockQuery.rpc.mockResolvedValueOnce({
      data: { id: '1', endpoint: 'https://push.example/1', is_active: true },
      error: null,
    });
    const okSaved = await savePushSubscription('https://push.example/1', 'p', 'a');
    expect(okSaved).toEqual({ id: '1', endpoint: 'https://push.example/1', is_active: true });
    expect(hoisted.mockQuery.rpc).toHaveBeenCalledWith(
      'upsert_push_subscription',
      expect.objectContaining({ p_endpoint: 'https://push.example/1', p_p256dh: 'p', p_auth: 'a' })
    );

    hoisted.mockQuery.rpc.mockResolvedValueOnce({ data: null, error: new Error('x') });
    const saved = await savePushSubscription('e', 'p', 'a');
    expect(saved).toBeNull();

    hoisted.mockQuery.rpc.mockResolvedValueOnce({ data: true, error: null });
    const okRemoved = await removePushSubscription('https://push.example/1');
    expect(okRemoved).toBe(true);

    hoisted.mockQuery.rpc.mockResolvedValueOnce({ data: null, error: new Error('x') });
    const removed = await removePushSubscription('e');
    expect(removed).toBe(false);
  });
});


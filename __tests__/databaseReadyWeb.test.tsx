// Graphify review on PR 4: on the web build, a failed database open left the
// app blank forever. The hook must report the error so the layout can show it.

import { renderHook, waitFor } from '@testing-library/react-native';

import { useDatabaseReady } from '../src/db/ready.web';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(async () => Promise.reject(new Error('storage blocked'))) }));

it('reports a failed open instead of waiting forever', async () => {
  const { result } = await renderHook(() => useDatabaseReady());
  await waitFor(() => expect(result.current).toEqual({ ready: false, error: 'storage blocked' }));
});

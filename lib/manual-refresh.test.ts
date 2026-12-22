import { describe, expect, it, vi } from 'vitest';
import {
  refreshMountedWidgets,
  refreshWidgetsOnce,
  subscribeManualRefresh,
} from './manual-refresh';

describe('manual navbar refresh', () => {
  it('awaits mounted widgets and unregisters unmounted widgets', async () => {
    const refresh = vi.fn(async () => {});
    const unsubscribe = subscribeManualRefresh(refresh);
    await refreshMountedWidgets();
    expect(refresh).toHaveBeenCalledTimes(1);
    unsubscribe();
    await refreshMountedWidgets();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it('refreshes other widgets even if one fails', async () => {
    const removeFailure = subscribeManualRefresh(() => {
      throw new Error('offline');
    });
    const healthy = vi.fn(async () => {});
    const removeHealthy = subscribeManualRefresh(healthy);
    try {
      await expect(refreshMountedWidgets()).rejects.toThrow('offline');
      expect(healthy).toHaveBeenCalledOnce();
    } finally {
      removeFailure();
      removeHealthy();
    }
  });
});

describe('recarga única (lançamento novo no próprio Vetra)', () => {
  it('lê uma vez e não para por um erro', async () => {
    const refresh = vi.fn();
    const removeFailure = subscribeManualRefresh(() => {
      throw new Error('offline');
    });
    const unsubscribe = subscribeManualRefresh(refresh);
    await refreshWidgetsOnce();
    expect(refresh).toHaveBeenCalledTimes(1);
    removeFailure();
    unsubscribe();
  });
});

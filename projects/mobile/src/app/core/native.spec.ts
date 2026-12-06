import { describe, expect, it } from 'vitest';
import { isRootPath, setupNative } from './native';

describe('native shell', () => {
  it('treats the tab roots and login as roots, ignoring query and hash', () => {
    expect(isRootPath('/tabs/home')).toBe(true);
    expect(isRootPath('/tabs/fees?x=1')).toBe(true);
    expect(isRootPath('/login#top')).toBe(true);
    expect(isRootPath('/tabs/home/attendance')).toBe(false);
    expect(isRootPath('/tabs/messages/abc')).toBe(false);
  });

  it('does nothing in the browser', async () => {
    const platform = { backButton: { subscribeWithPriority: () => expect.unreachable() } };
    await expect(setupNative(platform as never, () => '/tabs/home')).resolves.toBeUndefined();
  });
});

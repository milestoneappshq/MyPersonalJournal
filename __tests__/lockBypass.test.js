import {AppState} from 'react-native';
import {lockBypass, runExternal} from '../src/utils/lockBypass';

jest.useFakeTimers();

describe('lockBypass', () => {
  it('is active during the call and clears shortly after returning', async () => {
    AppState.currentState = 'active';
    let during;
    await runExternal(async () => {
      during = lockBypass.isActive();
    });
    expect(during).toBe(true);
    expect(lockBypass.isActive()).toBe(true); // settle window for late background event
    jest.advanceTimersByTime(2000);
    expect(lockBypass.isActive()).toBe(false);
  });

  it('stays active while backgrounded and clears after returning', async () => {
    AppState.currentState = 'background';
    await runExternal(async () => {});
    expect(lockBypass.isActive()).toBe(true);
    jest.advanceTimersByTime(5000);
    expect(lockBypass.isActive()).toBe(true);
    lockBypass.onForeground();
    jest.advanceTimersByTime(2000);
    expect(lockBypass.isActive()).toBe(false);
  });

  it('still clears when the wrapped call throws', async () => {
    AppState.currentState = 'active';
    await expect(runExternal(async () => { throw new Error('x'); })).rejects.toThrow('x');
    jest.advanceTimersByTime(2000);
    expect(lockBypass.isActive()).toBe(false);
  });
});

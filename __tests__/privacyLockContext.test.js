import React, {useContext} from 'react';
import {AppState} from 'react-native';
import renderer, {act} from 'react-test-renderer';
import {PrivacyLockProvider, PrivacyLockContext} from '../src/context/PrivacyLockContext';
import {privacyLock} from '../src/utils/privacyLock';

let ctx;
const Probe = () => {
  ctx = useContext(PrivacyLockContext);
  return null;
};

const flush = () => act(async () => { await new Promise(r => setImmediate(r)); });

describe('PrivacyLockContext biometrics', () => {
  beforeEach(async () => {
    await privacyLock.resetLock();
    await privacyLock.setPin('1234');
    await privacyLock.setEnabled(true);
    jest.spyOn(privacyLock, 'checkBiometrics').mockResolvedValue({available: true, biometryType: 'FaceID'});
  });
  afterEach(() => jest.restoreAllMocks());

  it('starts locked and unlocks via biometrics once, ignoring repeat calls', async () => {
    const auth = jest
      .spyOn(privacyLock, 'authenticateBiometrics')
      .mockResolvedValue({success: true});
    await act(async () => { renderer.create(<PrivacyLockProvider><Probe /></PrivacyLockProvider>); });
    await flush();
    expect(ctx.isLocked).toBe(true);

    await act(async () => { await ctx.unlockWithBiometrics(); });
    expect(ctx.isLocked).toBe(false);

    // Already unlocked: a stray second call must not prompt again
    await act(async () => { await ctx.unlockWithBiometrics(); });
    expect(auth).toHaveBeenCalledTimes(1);
  });

  it('stays locked when biometrics fail or are cancelled, PIN still works', async () => {
    jest.spyOn(privacyLock, 'authenticateBiometrics').mockResolvedValue({success: false});
    await act(async () => { renderer.create(<PrivacyLockProvider><Probe /></PrivacyLockProvider>); });
    await flush();
    await act(async () => { await ctx.unlockWithBiometrics(); });
    expect(ctx.isLocked).toBe(true);
    await act(async () => { await ctx.unlockWithPin('1234'); });
    expect(ctx.isLocked).toBe(false);
  });
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import {auth} from '../src/utils/auth';
import {privacyLock} from '../src/utils/privacyLock';

beforeEach(async () => {
  await AsyncStorage.clear();
  await auth.deleteAccount();
  await privacyLock.resetLock();
});

describe('auth (Keychain)', () => {
  it('stores credentials in the Keychain, not AsyncStorage', async () => {
    await auth.login('ali', 'pw1', 'Rex', 'Pet?');
    expect(await AsyncStorage.getItem('auth_credentials')).toBeNull();
    expect((await auth.login('ali', 'pw1')).success).toBe(true);
    expect((await auth.login('ali', 'bad')).success).toBe(false);
  });

  it('matches security answers ignoring case and whitespace', async () => {
    await auth.login('ali', 'pw1', 'Rex', 'Pet?');
    expect(await auth.verifySecurityAnswer('  rEX ')).toBe(true);
    expect(await auth.verifySecurityAnswer('Max')).toBe(false);
  });

  it('migrates legacy plaintext credentials on first use', async () => {
    await AsyncStorage.setItem('auth_credentials', JSON.stringify({username: 'old', password: 'pw'}));
    await AsyncStorage.setItem('security_qa', JSON.stringify({question: 'Q?', answer: 'A'}));
    // Migration is memoized per app launch, so load a fresh module instance.
    let freshAuth;
    jest.isolateModules(() => {
      freshAuth = require('../src/utils/auth').auth;
    });
    expect((await freshAuth.login('old', 'pw')).success).toBe(true);
    expect(await AsyncStorage.getItem('auth_credentials')).toBeNull();
    expect(await AsyncStorage.getItem('security_qa')).toBeNull();
    expect(await freshAuth.getSecurityQuestion()).toBe('Q?');
  });
});

describe('PIN lockout', () => {
  it('locks out after 5 wrong attempts, even for the right PIN', async () => {
    await privacyLock.setPin('1234');
    expect(await privacyLock.verifyPin('1234')).toBe(true);
    for (let i = 0; i < 5; i++) {
      expect(await privacyLock.verifyPin('0000')).toBe(false);
    }
    expect(await privacyLock.getLockoutRemaining()).toBeGreaterThan(0);
    expect(await privacyLock.verifyPin('1234')).toBe(false);
  });

  it('resets the counter after a correct PIN', async () => {
    await privacyLock.setPin('1234');
    await privacyLock.verifyPin('0000');
    await privacyLock.verifyPin('1234');
    for (let i = 0; i < 4; i++) await privacyLock.verifyPin('0000');
    expect(await privacyLock.verifyPin('1234')).toBe(true);
  });
});

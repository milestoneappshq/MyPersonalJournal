import * as Keychain from 'react-native-keychain';

// Thin wrapper over the OS Keychain (iOS) / Keystore-backed storage (Android).
// Each logical secret lives under its own service name as a {username, password}
// pair, so related values (e.g. username + password) stay together.
const OPTIONS = {
  accessible: Keychain.ACCESSIBLE?.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secureStore = {
  async get(service) {
    try {
      const result = await Keychain.getGenericPassword({service});
      return result ? {username: result.username, password: result.password} : null;
    } catch (error) {
      console.warn(`secureStore.get(${service}) failed:`, error);
      return null;
    }
  },

  async set(service, username, password) {
    const result = await Keychain.setGenericPassword(username, password, {
      service,
      ...OPTIONS,
    });
    if (!result) {
      throw new Error(`secureStore.set(${service}) failed`);
    }
    return true;
  },

  async remove(service) {
    try {
      await Keychain.resetGenericPassword({service});
      return true;
    } catch (error) {
      console.warn(`secureStore.remove(${service}) failed:`, error);
      return false;
    }
  },
};

import AsyncStorage from '@react-native-async-storage/async-storage';
import {secureStore} from './secureStore';

// Secrets live in the Keychain. AsyncStorage keeps only the non-secret session flag.
const AUTH_SERVICE = 'com.baltorotech.myjournal.auth'; // username / password
const SECURITY_SERVICE = 'com.baltorotech.myjournal.security'; // question / answer

// Legacy plaintext AsyncStorage keys (migrated into the Keychain on first use)
const LEGACY_AUTH_KEY = 'auth_credentials';
const LEGACY_SECURITY_KEY = 'security_qa';

const SESSION_KEY = 'session_active'; // persists logged-in state across restarts
const SESSION_TIMEOUT = 10 * 60 * 1000; // 10 minutes in milliseconds (legacy, kept for isSessionExpired)
const DEFAULT_QUESTION = "What is your favorite childhood pet's name?";

const normalizeAnswer = value => String(value ?? '').trim().toLowerCase();

let migrationPromise = null;

// Moves plaintext credentials/security answer from AsyncStorage into the Keychain.
// Legacy data is removed only after the Keychain write succeeds.
const migrateLegacy = () => {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      try {
        const [legacyAuth, legacySecurity] = await Promise.all([
          AsyncStorage.getItem(LEGACY_AUTH_KEY),
          AsyncStorage.getItem(LEGACY_SECURITY_KEY),
        ]);

        if (legacyAuth) {
          const {username, password} = JSON.parse(legacyAuth);
          await secureStore.set(AUTH_SERVICE, username, password);
          await AsyncStorage.removeItem(LEGACY_AUTH_KEY);
        }
        if (legacySecurity) {
          const {question, answer} = JSON.parse(legacySecurity);
          await secureStore.set(SECURITY_SERVICE, question, answer);
          await AsyncStorage.removeItem(LEGACY_SECURITY_KEY);
        }
      } catch (error) {
        console.error('Credential migration failed:', error);
        migrationPromise = null; // retry next time
      }
    })();
  }
  return migrationPromise;
};

const getCredentials = async () => {
  await migrateLegacy();
  return secureStore.get(AUTH_SERVICE);
};

export const auth = {
  lastActivity: null,

  async login(username, password, securityAnswer = null, question = null) {
    try {
      const credentials = await getCredentials();

      if (!credentials) {
        // First time login - store credentials and security answer
        if (!securityAnswer) {
          return {needsSecuritySetup: true};
        }

        await secureStore.set(AUTH_SERVICE, username, password);
        await secureStore.set(
          SECURITY_SERVICE,
          question || DEFAULT_QUESTION,
          securityAnswer,
        );
        await AsyncStorage.setItem(SESSION_KEY, 'true'); // mark session active

        this.updateActivity();
        return {success: true};
      }

      if (
        credentials.username === username &&
        credentials.password === password
      ) {
        await AsyncStorage.setItem(SESSION_KEY, 'true'); // mark session active
        this.updateActivity();
        return {success: true};
      }

      return {success: false};
    } catch (error) {
      console.error('Login error:', error);
      return {success: false};
    }
  },

  async isAuthenticated() {
    const credentials = await getCredentials();
    return !!credentials && !this.isSessionExpired();
  },

  async getSecurityQuestion() {
    await migrateLegacy();
    const data = await secureStore.get(SECURITY_SERVICE);
    return data?.username || DEFAULT_QUESTION;
  },

  async resetPassword(newPassword, answer) {
    try {
      if (await this.verifySecurityAnswer(answer)) {
        const credentials = await getCredentials();
        if (!credentials) return false;

        await secureStore.set(AUTH_SERVICE, credentials.username, newPassword);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Reset password error:', error);
      return false;
    }
  },

  isSessionExpired() {
    if (!this.lastActivity) return true;

    const currentTime = Date.now();
    return currentTime - this.lastActivity > SESSION_TIMEOUT;
  },

  updateActivity() {
    this.lastActivity = Date.now();
  },

  async logout() {
    // Clear in-memory session and remove persistent session flag.
    // Credentials remain in the Keychain so the user can sign back in.
    this.lastActivity = null;
    await AsyncStorage.removeItem(SESSION_KEY);
  },

  async setSecurityQuestion(question, answer) {
    try {
      await secureStore.set(SECURITY_SERVICE, question, answer);
      return true;
    } catch (error) {
      console.error('Error setting security question:', error);
      return false;
    }
  },

  async verifySecurityAnswer(answer) {
    try {
      await migrateLegacy();
      const data = await secureStore.get(SECURITY_SERVICE);
      if (!data) return false;
      return normalizeAnswer(data.password) === normalizeAnswer(answer);
    } catch (error) {
      console.error('Error verifying security answer:', error);
      return false;
    }
  },

  async getCredentialsWithSecurity(answer) {
    if (await this.verifySecurityAnswer(answer)) {
      return getCredentials();
    }
    return null;
  },

  async hasAccount() {
    try {
      return !!(await getCredentials());
    } catch (error) {
      return false;
    }
  },

  async isLoggedIn() {
    try {
      // Check the persistent session flag instead of in-memory lastActivity.
      const sessionFlag = await AsyncStorage.getItem(SESSION_KEY);
      return sessionFlag === 'true';
    } catch (error) {
      return false;
    }
  },

  async deleteAccount() {
    try {
      await Promise.all([
        secureStore.remove(AUTH_SERVICE),
        secureStore.remove(SECURITY_SERVICE),
        AsyncStorage.multiRemove([LEGACY_AUTH_KEY, LEGACY_SECURITY_KEY, SESSION_KEY]),
      ]);
      this.lastActivity = null;
      return true;
    } catch (error) {
      console.error('Error deleting account:', error);
      return false;
    }
  },

  async getUsername() {
    try {
      // Only return username if an active session exists
      const sessionFlag = await AsyncStorage.getItem(SESSION_KEY);
      if (sessionFlag !== 'true') return null;
      const credentials = await getCredentials();
      return credentials ? credentials.username : null;
    } catch (error) {
      console.error('Error getting username:', error);
      return null;
    }
  },
};

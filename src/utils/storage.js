import AsyncStorage from '@react-native-async-storage/async-storage';
import RNFS from 'react-native-fs';

const ENTRIES_KEY = 'journal_entries';
export const TWO_HOURS = 2 * 60 * 60 * 1000; // 2 hours in milliseconds
export const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
export const MILLISECONDS_PER_MIN = 60 * 1000;

// Converts a file:// URI to a plain filesystem path (decoding %20 etc.).
const uriToPath = uri => {
  if (typeof uri !== 'string' || !uri.startsWith('file://')) {
    return null;
  }
  const raw = uri.replace('file://', '');
  try {
    return decodeURIComponent(raw);
  } catch (e) {
    return raw;
  }
};

// Serializes every read-modify-write on the entries list so concurrent callers
// (polling, saves, deletes) can't overwrite each other's changes.
let queueTail = Promise.resolve();
const enqueue = task => {
  const run = queueTail.then(task, task);
  queueTail = run.catch(() => {});
  return run;
};

export const storage = {
  getEntries() {
    return enqueue(() => this._getEntries());
  },

  async _getEntries() {
    try {
      const storedEntries = await AsyncStorage.getItem(ENTRIES_KEY);
      const entries = storedEntries ? JSON.parse(storedEntries) : [];

      const currentTime = new Date().getTime();
      const validEntries = [];

      for (const entry of entries) {
        // Check both old (destructTime) and new (expirationTime) formats
        const shouldExpire = entry.expirationTime
          ? currentTime >= entry.expirationTime
          : entry.destructTime &&
            currentTime - new Date(entry.date).getTime() >= entry.destructTime;

        if (!shouldExpire) {
          validEntries.push(entry);
        } else {
          // Clean up associated media files if they exist
          if (entry.media && entry.media.length > 0) {
            await this.cleanupMediaFiles(entry.media);
          }
        }
      }

      if (validEntries.length !== entries.length) {
        await AsyncStorage.setItem(ENTRIES_KEY, JSON.stringify(validEntries));
      }

      return validEntries;
    } catch (error) {
      console.error('Error loading entries:', error);
      return [];
    }
  },

  async cleanupMediaFiles(mediaArray) {
    try {
      const mediaDir = `${RNFS.DocumentDirectoryPath}/journal_media`;
      for (const mediaItem of mediaArray) {
        const filePath = uriToPath(mediaItem && mediaItem.uri);
        // Only ever delete files the app itself copied into journal_media.
        if (
          !filePath ||
          !filePath.startsWith(`${mediaDir}/`) ||
          filePath.split('/').includes('..')
        ) {
          continue;
        }
        try {
          if (await RNFS.exists(filePath)) {
            await RNFS.unlink(filePath);
          }
        } catch (err) {
          console.warn('Failed to delete media file:', err);
        }
      }
    } catch (error) {
      console.error('Error cleaning up media files:', error);
    }
  },

  async persistMediaFiles(mediaArray) {
    if (!mediaArray || !mediaArray.length) return [];
    try {
      const mediaDir = `${RNFS.DocumentDirectoryPath}/journal_media`;
      if (!(await RNFS.exists(mediaDir))) {
        await RNFS.mkdir(mediaDir);
      }
      const persisted = [];
      for (const item of mediaArray) {
        if (!item.uri || !item.uri.startsWith('file://')) {
          persisted.push(item);
          continue;
        }
        const rawPath = uriToPath(item.uri);
        // If already inside the permanent journal_media folder, keep it
        if (rawPath.startsWith(mediaDir)) {
          persisted.push(item);
          continue;
        }
        try {
          const fileBase = rawPath.split('/').pop() || '';
          const dot = fileBase.lastIndexOf('.');
          const ext = dot > 0 ? fileBase.slice(dot + 1) : 'dat';
          const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`;
          const destPath = `${mediaDir}/${fileName}`;
          if (await RNFS.exists(rawPath)) {
            await RNFS.copyFile(rawPath, destPath);
            persisted.push({...item, uri: `file://${destPath}`});
          } else {
            persisted.push(item);
          }
        } catch (err) {
          console.warn('Failed to persist media file:', err);
          persisted.push(item);
        }
      }
      return persisted;
    } catch (e) {
      console.warn('Error in persistMediaFiles:', e);
      return mediaArray;
    }
  },

  saveEntry(entry) {
    return enqueue(() => this._saveEntry(entry));
  },

  async _saveEntry(entry) {
    try {
      const entries = await this._getEntries();
      const entryId = entry.id || Date.now().toString();

      // Ensure media files are persisted in app document storage
      const persistedMedia = entry.media && entry.media.length > 0
        ? await this.persistMediaFiles(entry.media)
        : entry.media || [];

      // Calculate expiration time if not already set
      const expirationTime =
        entry.expirationTime ||
        (entry.destructTime > 0
          ? new Date().getTime() + entry.destructTime
          : 0);

      const newEntry = {
        ...entry,
        id: entryId,
        media: persistedMedia,
        date: entry.date || new Date().toISOString(),
        destructTime: entry.destructTime || 0,
        expirationTime,
      };

      // If updating an existing entry, replace it
      const existingIndex = entries.findIndex(e => e.id === entryId);
      if (existingIndex >= 0) {
        // Clean up old media files if they're being replaced
        if (entry.media && entries[existingIndex].media) {
          const oldMedia = entries[existingIndex].media.filter(
            oldItem =>
              !entry.media.some(newItem => newItem.uri === oldItem.uri),
          );
          await this.cleanupMediaFiles(oldMedia);
        }

        entries[existingIndex] = newEntry;
      } else {
        entries.push(newEntry);
      }

      await AsyncStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
      return newEntry;
    } catch (error) {
      console.error('Error saving entry:', error);
      return false;
    }
  },

  updateEntry(updatedEntry) {
    return this.saveEntry(updatedEntry);
  },

  deleteEntry(entryId) {
    return enqueue(() => this._deleteEntry(entryId));
  },

  async _deleteEntry(entryId) {
    try {
      const entries = await this._getEntries();
      const entryToDelete = entries.find(entry => entry.id === entryId);

      if (entryToDelete) {
        // Clean up associated media files
        if (entryToDelete.media && entryToDelete.media.length > 0) {
          await this.cleanupMediaFiles(entryToDelete.media);
        }

        const filteredEntries = entries.filter(entry => entry.id !== entryId);
        await AsyncStorage.setItem(
          ENTRIES_KEY,
          JSON.stringify(filteredEntries),
        );
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error deleting entry:', error);
      return false;
    }
  },

  clearEntries() {
    return enqueue(() => this._clearEntries());
  },

  async _clearEntries() {
    try {
      // First clean up all media files
      const entries = await this._getEntries();
      for (const entry of entries) {
        if (entry.media && entry.media.length > 0) {
          await this.cleanupMediaFiles(entry.media);
        }
      }

      await AsyncStorage.removeItem(ENTRIES_KEY);
      return true;
    } catch (error) {
      console.error('Error clearing entries:', error);
      return false;
    }
  },
};

jest.mock('react-native-fs', () => ({
  DocumentDirectoryPath: '/docs',
  exists: jest.fn(),
  unlink: jest.fn(),
  mkdir: jest.fn(),
  copyFile: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

const RNFS = require('react-native-fs');
const {storage} = require('../src/utils/storage');

beforeEach(() => {
  jest.clearAllMocks();
  RNFS.exists.mockResolvedValue(true);
});

describe('cleanupMediaFiles', () => {
  it('deletes files inside journal_media, decoding the URI', async () => {
    await storage.cleanupMediaFiles([
      {uri: 'file:///docs/journal_media/my%20photo.jpg'},
    ]);
    expect(RNFS.unlink).toHaveBeenCalledWith('/docs/journal_media/my photo.jpg');
  });

  it('never deletes files outside journal_media', async () => {
    await storage.cleanupMediaFiles([
      {uri: 'file:///storage/emulated/0/DCIM/photo.jpg'},
      {uri: 'file:///docs/journal_media/../secret.db'},
      {uri: 'content://media/1'},
      {},
    ]);
    expect(RNFS.unlink).not.toHaveBeenCalled();
  });
});

describe('persistMediaFiles', () => {
  it('uses a safe extension when the path has no dot', async () => {
    RNFS.exists.mockImplementation(async p => p !== '/docs/journal_media');
    const [item] = await storage.persistMediaFiles([{uri: 'file:///cache/dir.x/noext'}]);
    expect(item.uri).toMatch(/^file:\/\/\/docs\/journal_media\/[^/]+\.dat$/);
  });
});

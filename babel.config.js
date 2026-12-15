module.exports = {
  presets: ['module:@react-native/babel-preset'],
  env: {
    production: {
      // Strip console.log/info/debug from release bundles (keeps warn/error)
      plugins: [['transform-remove-console', {exclude: ['error', 'warn']}]],
    },
  },
};

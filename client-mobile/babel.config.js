module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      'react-native-reanimated/plugin',
      [
        'module-resolver',
        {
          root: ['./src'],
          extensions: ['.ios.js', '.android.js', '.js', '.ts', '.tsx', '.json'],
          alias: {
            '@api': './src/api',
            '@components': './src/components',
            '@navigation': './src/navigation',
            '@screens': './src/screens',
            '@store': './src/store',
            '@hooks': './src/hooks',
            '@services': './src/services',
            '@utils': './src/utils',
            '@theme': './src/theme',
            '@assets': './assets',
          },
        },
      ],
    ],
  };
};

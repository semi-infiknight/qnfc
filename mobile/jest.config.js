module.exports = {
  preset: 'jest-expo',
  transform: {
    '^.+\\.(js|jsx|ts|tsx|mjs|cjs)$': 'babel-jest',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(?:.+\\/)?(?:react-native|@react-native|@react-native-community|expo|@expo|expo-modules-core|@solana|react-native-nfc-manager|tweetnacl|bs58|buffer|zustand|uuid)\\/)',
  ],
  testMatch: ['**/tests/**/*.test.ts', '**/tests/**/*.test.tsx'],
  moduleNameMapper: {
    '^rpc-websockets$': '<rootDir>/node_modules/rpc-websockets/dist/index.cjs',
    '^react-native-nfc-manager$': '<rootDir>/tests/__mocks__/react-native-nfc-manager.ts',
  },
};

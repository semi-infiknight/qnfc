module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.ts'],
  moduleNameMapper: {
    '^react-native-nfc-manager$': '<rootDir>/tests/__mocks__/nfc-manager.ts',
  },
};

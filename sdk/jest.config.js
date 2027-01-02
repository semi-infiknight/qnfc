module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.ts'],
  transform: { '^.+\\.[tj]s$': 'ts-jest' },
  transformIgnorePatterns: ['node_modules/(?!(@noble|@scure|slip39)/)'],
  moduleNameMapper: {
    '^react-native-nfc-manager$': '<rootDir>/tests/__mocks__/nfc-manager.ts',
  },
};

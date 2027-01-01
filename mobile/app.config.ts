import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'qNFC',
  slug: 'qnfc',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'dark',
  backgroundColor: '#0a0a0f',
  splash: {
    backgroundColor: '#0a0a0f',
  },
  ios: {
    supportsTablet: false,
    infoPlist: {
      NFCReaderUsageDescription: 'qNFC needs NFC to communicate with your post-quantum smart card.',
      com.apple.developer.nfc.readersession.formats: ['TAG'],
    },
    bundleIdentifier: 'com.qnfc.mobile',
  },
  android: {
    package: 'com.qnfc.mobile',
    permissions: ['android.permission.NFC'],
    intentFilters: [
      {
        action: 'android.nfc.action.TECH_DISCOVERED',
      },
    ],
    techList: [['android.nfc.tech.IsoDep']],
  },
  plugins: [
    [
      'react-native-nfc-manager',
      {
        NFCReaderUsageDescription: 'qNFC needs NFC to communicate with your post-quantum smart card.',
      },
    ],
  ],
  extra: {
    rpcUrl: process.env.EXPO_PUBLIC_RPC_URL ?? 'https://api.devnet.solana.com',
    cluster: process.env.EXPO_PUBLIC_CLUSTER ?? 'devnet',
  },
});

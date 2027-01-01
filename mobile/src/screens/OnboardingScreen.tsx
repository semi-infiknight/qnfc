import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useWallet } from '../store/walletStore';
import { cardService } from '../services/CardService';
import { useCard } from '../hooks/useCard';

export default function OnboardingScreen({ navigation }: any) {
  const { connect, loadAddress } = useCard();
  const store = useWallet();
  const [step, setStep] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleSetup = async () => {
    setLoading(true);
    setError('');
    try {
      setStep(1);
      const info = await connect();
      if (!info.keysInitialized) {
        setStep(2);
        await cardService.generateKeys();
      }
      setStep(3);
      await loadAddress();
      store.setOnboarding(true);
      navigation.replace('Home');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Setup failed');
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    'Welcome to Horqrux — the post-quantum NFC card wallet for Solana.',
    'Tap your card against the phone to connect.',
    'Generating secure keys on the card...',
    'Reading wallet address...',
  ];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.logo}>Horqrux</Text>
      <Text style={styles.tagline}>Post-quantum NFC card for Solana</Text>

      <View style={styles.card}>
        <Text style={styles.stepText}>{steps[step]}</Text>
        {loading && <ActivityIndicator color="#14F195" style={{ marginTop: 16 }} />}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      <TouchableOpacity style={styles.button} onPress={handleSetup} disabled={loading}>
        <Text style={styles.buttonText}>
          {store.onboardingComplete ? 'Card Ready' : 'Set Up Card'}
        </Text>
      </TouchableOpacity>

      <Text style={styles.hint}>
        Keys are generated inside the card's secure element and never leave it.
        Ed25519 + ML-DSA-44 + FN-DSA-512 hybrid post-quantum signing.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#0a0a0f', padding: 24, justifyContent: 'center' },
  logo: { fontSize: 56, fontWeight: 'bold', color: '#14F195', textAlign: 'center' },
  tagline: { fontSize: 14, color: '#9945FF', textAlign: 'center', marginBottom: 32 },
  card: { backgroundColor: '#16161f', borderRadius: 16, padding: 24, marginBottom: 24 },
  stepText: { color: '#e0e0e0', fontSize: 15, textAlign: 'center' },
  button: { backgroundColor: '#14F195', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#0a0a0f', fontSize: 17, fontWeight: '700' },
  error: { color: '#ff6b6b', marginTop: 12, textAlign: 'center' },
  hint: { color: '#666', fontSize: 12, textAlign: 'center', marginTop: 24 },
});

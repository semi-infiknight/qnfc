import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { cardService } from '../services/CardService';

export default function SettingsScreen() {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');

  const handleGenerateKeys = async () => {
    setLoading(true);
    setStatus('Tap card to generate keys...');
    try {
      const result = await cardService.generateKeys();
      setStatus('Keys generated on card. Ed25519 hash: ' +
        Array.from(result.ed25519PkHash.slice(0, 8)).map(b => b.toString(16).padStart(2, '0')).join(''));
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    Alert.alert(
      'Factory Reset',
      'This will wipe all keys from the card. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            setStatus('Tap card to confirm reset...');
            try {
              await cardService.resetCard(pin);
              setStatus('Card reset. All keys wiped.');
            } catch (e) {
              setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Settings</Text>

      <Text style={styles.sectionTitle}>Key Management</Text>
      <TouchableOpacity style={styles.button} onPress={handleGenerateKeys} disabled={loading}>
        <Text style={styles.buttonText}>Generate New Keys</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Danger Zone</Text>
      <TextInput
        style={styles.input}
        placeholder="PIN (required for reset)"
        placeholderTextColor="#666"
        secureTextEntry
        keyboardType="number-pad"
        value={pin}
        onChangeText={setPin}
        maxLength={8}
      />
      <TouchableOpacity
        style={[styles.button, styles.dangerButton]}
        onPress={handleReset}
        disabled={loading || !pin}
      >
        <Text style={styles.dangerButtonText}>Factory Reset Card</Text>
      </TouchableOpacity>

      {loading && <ActivityIndicator size="small" color="#ff6b6b" style={{ marginTop: 12 }} />}
      {status ? <Text style={styles.status}>{status}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a0f',
    padding: 24,
    paddingTop: 60,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#14F195',
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    color: '#9945FF',
    marginTop: 20,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  button: {
    backgroundColor: '#14F195',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
    marginTop: 8,
    alignItems: 'center',
  },
  dangerButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#ff6b6b',
  },
  buttonText: {
    color: '#0a0a0f',
    fontSize: 15,
    fontWeight: '600',
  },
  dangerButtonText: {
    color: '#ff6b6b',
    fontSize: 15,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#16161f',
    color: '#e0e0e0',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    fontSize: 14,
  },
  status: {
    color: '#aaa',
    fontSize: 13,
    marginTop: 16,
    textAlign: 'center',
  },
});

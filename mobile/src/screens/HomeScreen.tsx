import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { cardService } from '../services/CardService';
import { CardInfo } from '../services/ApduClient';

export default function HomeScreen({ navigation }: any) {
  const [loading, setLoading] = useState(false);
  const [cardInfo, setCardInfo] = useState<CardInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  const connectCard = async () => {
    setLoading(true);
    setError(null);
    try {
      const info = await cardService.connect();
      setCardInfo(info);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Connection failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Horqrux</Text>
      <Text style={styles.subtitle}>Solana Post-Quantum NFC Card</Text>

      {loading && <ActivityIndicator size="large" color="#14F195" />}

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {cardInfo && (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            Firmware: v{cardInfo.versionMajor}.{cardInfo.versionMinor}.{cardInfo.versionPatch}
          </Text>
          <Text style={styles.infoText}>
            UID: {Array.from(cardInfo.cardUid).map(b => b.toString(16).padStart(2, '0')).join('')}
          </Text>
          <Text style={styles.infoText}>
            Keys: {cardInfo.keysInitialized ? 'Initialized' : 'Not initialized'}
          </Text>
          <Text style={styles.infoText}>
            Schemes: {cardInfo.supportedSchemes & 1 ? 'Ed25519 ' : ''}{cardInfo.supportedSchemes & 2 ? 'ML-DSA-44' : ''}
          </Text>
          <Text style={styles.infoText}>
            PIN: {cardInfo.pinVerified ? 'Verified' : 'Not verified'}
          </Text>
        </View>
      )}

      <TouchableOpacity style={styles.button} onPress={connectCard} disabled={loading}>
        <Text style={styles.buttonText}>
          {cardInfo ? 'Reconnect Card' : 'Tap Card to Connect'}
        </Text>
      </TouchableOpacity>

      {cardInfo && (
        <>
          <TouchableOpacity
            style={[styles.button, styles.secondaryButton]}
            onPress={() => navigation.navigate('Wallet')}
          >
            <Text style={styles.buttonText}>Open Wallet</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.secondaryButton]}
            onPress={() => navigation.navigate('Settings')}
          >
            <Text style={styles.buttonText}>Settings</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0a0a0f',
    padding: 24,
  },
  title: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#14F195',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#9945FF',
    marginBottom: 32,
  },
  button: {
    backgroundColor: '#14F195',
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 12,
    marginTop: 16,
    minWidth: 240,
    alignItems: 'center',
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#14F195',
  },
  buttonText: {
    color: '#0a0a0f',
    fontSize: 16,
    fontWeight: '600',
  },
  infoBox: {
    backgroundColor: '#16161f',
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    minWidth: 280,
  },
  infoText: {
    color: '#e0e0e0',
    fontSize: 13,
    marginVertical: 2,
    fontFamily: 'monospace',
  },
  errorBox: {
    backgroundColor: '#3d1a1a',
    borderRadius: 8,
    padding: 12,
    marginTop: 16,
  },
  errorText: {
    color: '#ff6b6b',
    fontSize: 13,
  },
});

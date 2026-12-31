import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import { PublicKey } from '@solana/web3.js';
import { cardService } from '../services/CardService';
import { solanaService } from '../services/SolanaService';
import { SolanaService } from '../services/SolanaService';

const RPC_URL = 'https://api.devnet.solana.com';

export default function WalletScreen() {
  const [pubkey, setPubkey] = useState<string>('');
  const [mlDsaPubkey, setMlDsaPubkey] = useState<string>('');
  const [pin, setPin] = useState('');
  const [recipient, setRecipient] = useState('');
  const [amount, setAmount] = useState('0.01');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');

  const loadPubkeys = async () => {
    setLoading(true);
    setStatus('Tap card to load pubkeys...');
    try {
      const edPk = await cardService.getEd25519Pubkey();
      setPubkey(SolanaService.pubkeyToBase58(edPk));
      const mlPk = await cardService.getMlDsaPubkey();
      setMlDsaPubkey(
        Array.from(mlPk.slice(0, 16)).map(b => b.toString(16).padStart(2, '0')).join('') + '...'
      );
      setStatus('Keys loaded.');
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPin = async () => {
    setLoading(true);
    setStatus('Tap card to verify PIN...');
    try {
      const result = await cardService.verifyPin(pin);
      setStatus(result.success ? 'PIN verified.' : `PIN wrong. ${result.remainingTries} tries left.`);
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    if (!pubkey || !recipient || !amount) {
      Alert.alert('Missing fields', 'Load pubkey, enter recipient and amount.');
      return;
    }
    setLoading(true);
    setStatus('Building transaction...');
    try {
      const fromPk = new PublicKey(pubkey);
      const toPk = new PublicKey(recipient);
      const lamports = Math.floor(parseFloat(amount) * 1_000_000_000);

      const sig = await solanaService.transferAndSign(
        { fromPubkey: fromPk, toPubkey: toPk, lamports, rpcUrl: RPC_URL },
        async (msgBytes) => {
          setStatus('Tap card to sign transaction...');
          return cardService.signTransaction(msgBytes, 0x80);
        }
      );
      setStatus(`Sent! Signature: ${sig.slice(0, 20)}...`);
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Wallet</Text>

      <TouchableOpacity style={styles.button} onPress={loadPubkeys} disabled={loading}>
        <Text style={styles.buttonText}>Load Card Pubkeys</Text>
      </TouchableOpacity>

      {pubkey ? (
        <View style={styles.infoBox}>
          <Text style={styles.label}>Ed25519 Address:</Text>
          <Text style={styles.value} numberOfLines={1} ellipsizeMode="middle">{pubkey}</Text>
          <Text style={styles.label}>ML-DSA-44 Pubkey:</Text>
          <Text style={styles.value}>{mlDsaPubkey}</Text>
        </View>
      ) : null}

      <TextInput
        style={styles.input}
        placeholder="Card PIN"
        placeholderTextColor="#666"
        secureTextEntry
        keyboardType="number-pad"
        value={pin}
        onChangeText={setPin}
        maxLength={8}
      />
      <TouchableOpacity style={styles.button} onPress={handleVerifyPin} disabled={loading || !pin}>
        <Text style={styles.buttonText}>Verify PIN</Text>
      </TouchableOpacity>

      <Text style={styles.sectionTitle}>Send SOL (devnet)</Text>
      <TextInput
        style={styles.input}
        placeholder="Recipient address"
        placeholderTextColor="#666"
        value={recipient}
        onChangeText={setRecipient}
        autoCapitalize="none"
      />
      <TextInput
        style={styles.input}
        placeholder="Amount (SOL)"
        placeholderTextColor="#666"
        keyboardType="decimal-pad"
        value={amount}
        onChangeText={setAmount}
      />
      <TouchableOpacity style={[styles.button, styles.sendButton]} onPress={handleSend} disabled={loading}>
        <Text style={styles.buttonText}>Sign & Send</Text>
      </TouchableOpacity>

      {loading && <ActivityIndicator size="small" color="#14F195" style={{ marginTop: 12 }} />}
      {status ? <Text style={styles.status}>{status}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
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
    fontSize: 16,
    color: '#9945FF',
    marginTop: 24,
    marginBottom: 12,
  },
  button: {
    backgroundColor: '#14F195',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
    marginTop: 12,
    alignItems: 'center',
  },
  sendButton: {
    backgroundColor: '#9945FF',
  },
  buttonText: {
    color: '#0a0a0f',
    fontSize: 15,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#16161f',
    color: '#e0e0e0',
    borderRadius: 8,
    padding: 12,
    marginTop: 12,
    fontSize: 14,
  },
  infoBox: {
    backgroundColor: '#16161f',
    borderRadius: 10,
    padding: 14,
    marginTop: 12,
  },
  label: {
    color: '#888',
    fontSize: 11,
    marginTop: 6,
  },
  value: {
    color: '#14F195',
    fontSize: 12,
    fontFamily: 'monospace',
  },
  status: {
    color: '#aaa',
    fontSize: 13,
    marginTop: 16,
    textAlign: 'center',
  },
});

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { ALL_ACTION_KINDS, ACTION_CATALOG } from '../../../sdk/src/actions';
import { solanaActionsService } from '../services/SolanaActionsService';
import { dappSessionService } from '../services/DappSessionService';

export default function ActionsScreen() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const run = async (kind: string) => {
    setLoading(true);
    setStatus(`Tap card to ${kind}...`);
    try {
      const sol = parseFloat(amount) || 0;
      let res;
      switch (kind) {
        case 'transfer-sol':
          res = await solanaActionsService.sendSol(from, to, sol);
          break;
        case 'transfer-spl':
        case 'transfer-nft':
          res = await solanaActionsService.sendToken(from, to, to, sol);
          break;
        case 'swap':
          res = await solanaActionsService.swap(from, 'So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', sol);
          break;
        case 'stake-unstake':
          res = await solanaActionsService.unstake(from, to);
          break;
        case 'add-memo':
          res = await solanaActionsService.addMemo(from, amount || 'hello horqrux');
          break;
        default:
          setStatus(`Action ${kind} — build a dApp request via dappSessionService`);
          setLoading(false);
          return;
      }
      setStatus(`Signed + sent: ${res.signature.slice(0, 16)}...`);
    } catch (e) {
      setStatus(`Error: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Solana actions</Text>
      <TextInput style={styles.input} placeholder="Your address" value={from} onChangeText={setFrom} autoCapitalize="none" />
      <TextInput style={styles.input} placeholder="Recipient / mint / stake account" value={to} onChangeText={setTo} autoCapitalize="none" />
      <TextInput style={styles.input} placeholder="Amount (SOL) or memo" value={amount} onChangeText={setAmount} keyboardType="numeric" />
      {loading && <ActivityIndicator />}
      {ALL_ACTION_KINDS.map((kind) => (
        <TouchableOpacity key={kind} style={styles.actionButton} onPress={() => run(kind)}>
          <Text style={styles.actionText}>{ACTION_CATALOG[kind].title}</Text>
        </TouchableOpacity>
      ))}
      <Text style={styles.status}>{status}</Text>
      <Text style={styles.hint}>dApps: {dappSessionService.listPending().length} pending approval(s)</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0f', padding: 16 },
  title: { color: '#fff', fontSize: 22, fontWeight: 'bold', marginBottom: 12 },
  input: { backgroundColor: '#1a1a24', color: '#fff', borderRadius: 8, padding: 10, marginBottom: 8 },
  actionButton: { backgroundColor: '#7c3aed', borderRadius: 8, padding: 12, marginBottom: 8 },
  actionText: { color: '#fff', fontWeight: '600' },
  status: { color: '#9ca3af', marginTop: 12 },
  hint: { color: '#6b7280', marginTop: 4, marginBottom: 24 },
});

/**
 * ErrorBoundary — catches render errors and shows a fallback UI.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

interface Props {
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.message}>{this.state.error.message}</Text>
          <TouchableOpacity
            style={styles.button}
            onPress={() => this.setState({ error: null })}
          >
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0f', justifyContent: 'center', padding: 24 },
  title: { color: '#ff6b6b', fontSize: 22, fontWeight: 'bold', textAlign: 'center' },
  message: { color: '#aaa', fontSize: 14, textAlign: 'center', marginTop: 12 },
  button: { backgroundColor: '#14F195', padding: 14, borderRadius: 10, marginTop: 24, alignItems: 'center' },
  buttonText: { color: '#0a0a0f', fontWeight: '600' },
});

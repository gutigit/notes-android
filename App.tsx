// App.tsx
import React from 'react';
import { SafeAreaView, StyleSheet, Text } from 'react-native';

export default function App(): React.ReactElement {
  return React.createElement(
    SafeAreaView,
    { style: styles.root },
    React.createElement(Text, { style: styles.label }, 'Notes Android')
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: '#ffffff',
    fontSize: 18,
  },
});

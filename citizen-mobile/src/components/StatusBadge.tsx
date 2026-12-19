import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radius } from '../constants/theme';

interface StatusBadgeProps {
  label: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
}

export function StatusBadge({ label, tone = 'info' }: StatusBadgeProps) {
  const palette =
    tone === 'success'
      ? { bg: Colors.successSoft, fg: Colors.success }
      : tone === 'warning'
      ? { bg: Colors.warningSoft, fg: Colors.warning }
      : tone === 'danger'
      ? { bg: Colors.dangerSoft, fg: Colors.danger }
      : { bg: Colors.infoSoft, fg: Colors.primary };

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});

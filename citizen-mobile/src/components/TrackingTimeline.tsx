import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors } from '../constants/theme';

const STEPS = [
  { key: 'CREATED', label: 'Request received — alerting nearby ambulances' },
  { key: 'ASSIGNED', label: 'Verified ambulance accepted' },
  { key: 'HOSPITAL_CONFIRMED', label: 'Hospital destination confirmed' },
  { key: 'TRANSPORTING', label: 'Transporting to hospital' },
  { key: 'ARRIVED', label: 'Arrived at hospital' },
  { key: 'HANDOVER_COMPLETED', label: 'Handover completed' },
] as const;

interface TrackingTimelineProps {
  status: string;
  hasAmbulance: boolean;
}

export function TrackingTimeline({ status, hasAmbulance }: TrackingTimelineProps) {
  let activeIndex = STEPS.findIndex((s) => s.key === status);
  if (activeIndex < 0 && hasAmbulance) activeIndex = 1;
  if (status === 'CREATED' && hasAmbulance) activeIndex = 1;

  return (
    <View style={styles.list}>
      {STEPS.map((step, index) => {
        const done = activeIndex >= index;
        return (
          <View key={step.key} style={styles.row}>
            <View style={[styles.dot, done ? styles.dotDone : styles.dotPending]} />
            <Text style={[styles.label, done ? styles.labelDone : styles.labelPending]}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotDone: {
    backgroundColor: Colors.primary,
  },
  dotPending: {
    backgroundColor: Colors.border,
  },
  label: {
    fontSize: 14,
    flex: 1,
  },
  labelDone: {
    color: Colors.text,
    fontWeight: '600',
  },
  labelPending: {
    color: Colors.textMuted,
  },
});

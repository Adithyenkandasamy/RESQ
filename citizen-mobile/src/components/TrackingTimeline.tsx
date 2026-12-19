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
  const isHospitalConfirmed = [
    'HOSPITAL_CONFIRMED',
    'TRANSPORTING',
    'ARRIVED',
    'HANDOVER_COMPLETED',
  ].includes(status);
  const isTransporting = ['TRANSPORTING', 'ARRIVED', 'HANDOVER_COMPLETED'].includes(status);
  const isArrived = ['ARRIVED', 'HANDOVER_COMPLETED'].includes(status);
  const isHandoverDone = status === 'HANDOVER_COMPLETED';

  const doneMap: Record<string, boolean> = {
    CREATED: true,
    ASSIGNED: hasAmbulance,
    HOSPITAL_CONFIRMED: isHospitalConfirmed,
    TRANSPORTING: isTransporting,
    ARRIVED: isArrived,
    HANDOVER_COMPLETED: isHandoverDone,
  };

  return (
    <View style={styles.list}>
      {STEPS.map((step) => {
        const done = Boolean(doneMap[step.key]);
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

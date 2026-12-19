import React, { useState } from 'react';
import {
  Linking,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export interface ParsedCoords {
  latitude: number;
  longitude: number;
}

/**
 * Extracts latitude/longitude from a Google Maps URL (e.g. @12.9716,77.5946
 * or ?q=12.9716,77.5946) or plain "lat, lng" text.
 */
export function parseMapLocation(input: string): ParsedCoords | null {
  const cleaned = input.trim();
  if (!cleaned) return null;

  const patterns = [
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|query)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /^(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)$/,
  ];

  for (const regex of patterns) {
    const match = cleaned.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { latitude: lat, longitude: lng };
      }
    }
  }
  return null;
}

interface LocationMapPickerProps {
  latitude?: number | null;
  longitude?: number | null;
  onSelect: (coords: ParsedCoords) => void;
}

export const LocationMapPicker: React.FC<LocationMapPickerProps> = ({
  latitude,
  longitude,
  onSelect,
}) => {
  const [rawLink, setRawLink] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openGoogleMaps = () => {
    const url =
      latitude != null && longitude != null
        ? `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`
        : 'https://www.google.com/maps';
    Linking.openURL(url).catch(() => {});
  };

  const applyLocation = () => {
    const parsed = parseMapLocation(rawLink);
    if (!parsed) {
      setError('Paste a valid Google Maps link or "latitude, longitude".');
      return;
    }
    setError(null);
    onSelect(parsed);
    setRawLink('');
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Choose Location via Map App</Text>
      <TouchableOpacity style={styles.openBtn} onPress={openGoogleMaps}>
        <Text style={styles.openBtnText}>Open Google Maps to Pick Pin</Text>
      </TouchableOpacity>
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={rawLink}
          onChangeText={(t) => {
            setRawLink(t);
            if (error) setError(null);
          }}
          placeholder="Paste Maps link or lat, lng"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity style={styles.applyBtn} onPress={applyLocation}>
          <Text style={styles.applyBtnText}>Use</Text>
        </TouchableOpacity>
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E293B',
  },
  openBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  openBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  applyBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 8,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  error: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '500',
  },
});

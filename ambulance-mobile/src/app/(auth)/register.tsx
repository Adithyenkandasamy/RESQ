import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  useColorScheme,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import { AppInput } from '../../components/AppInput';
import { AppButton } from '../../components/AppButton';
import { Spacing, BorderRadius } from '../../constants/spacing';
import { ArrowLeft, ShieldAlert, Ambulance } from 'lucide-react-native';

const AMBULANCE_TYPES = ['BLS', 'ALS', 'ICU', 'PATIENT TRANSPORT'] as const;

export default function RegisterScreen() {
  const router = useRouter();
  const isDark = useColorScheme() === 'dark';
  const theme = isDark
    ? { bg: '#0B1220', card: '#111B2E', border: '#1E293B', text: '#F8FAFC', muted: '#94A3B8', accent: '#22C55E' }
    : { bg: '#F8FAFC', card: '#FFFFFF', border: '#E2E8F0', text: '#0F172A', muted: '#64748B', accent: '#16A34A' };

  const { registerCrew } = useAuth();

  // Driver details (per IMPLEMENTATION_PLAN.md Section 6.2)
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [licenceNumber, setLicenceNumber] = useState('');
  const [licenceExpiry, setLicenceExpiry] = useState('');

  // Ambulance vehicle details
  const [ambulanceIdentifier, setAmbulanceIdentifier] = useState('');
  const [ambulanceType, setAmbulanceType] = useState<string>('BLS');
  const [providerName, setProviderName] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  // Credentials
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRegister = async () => {
    setErrorMessage(null);

    if (!fullName.trim() || !email.trim() || !ambulanceIdentifier.trim() || !password.trim()) {
      setErrorMessage('Fill in full name, email, vehicle registration, and password.');
      return;
    }

    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await registerCrew({
        email: email.trim(),
        password,
        ambulance_identifier: ambulanceIdentifier.trim().toUpperCase(),
        contact_number: (contactNumber || mobile).trim() || undefined,
      });
      Alert.alert(
        'Registration Submitted',
        'Your ambulance unit is pending administrator verification. You can sign in once it is approved.',
        [{ text: 'Go to Sign In', onPress: () => router.replace('/(auth)/login') }]
      );
    } catch (err: any) {
      setErrorMessage(err.message || 'Registration failed. Check network or email.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: theme.bg }]}
    >
      <View style={[styles.topBar, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <ArrowLeft size={20} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.topBarTitle, { color: theme.text }]}>RESQ-AMBULANCE Registration</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerInfo}>
          <View style={[styles.iconBadge, { backgroundColor: isDark ? '#052E16' : '#DCFCE7' }]}>
            <Ambulance size={24} color={theme.accent} />
          </View>
          <Text style={[styles.mainTitle, { color: theme.text }]}>Driver & Vehicle Onboarding</Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            Complete your driver and ambulance details for administrator verification.
          </Text>
        </View>

        {errorMessage && (
          <View style={styles.errorBox}>
            <ShieldAlert size={16} color="#DC2626" />
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {/* Section A: Driver Details */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.accent }]}>1. Driver Details</Text>
          <AppInput label="Full Name *" placeholder="e.g. Arun Kumar" value={fullName} onChangeText={setFullName} />
          <AppInput label="Mobile Number" placeholder="+91 98765 43210" value={mobile} onChangeText={setMobile} keyboardType="phone-pad" />
          <AppInput label="Email Address *" placeholder="driver@ercs.org" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <AppInput label="Address / Base Area" placeholder="City, District" value={address} onChangeText={setAddress} />
          <AppInput label="Driving Licence Number" placeholder="e.g. TN38 20200012345" value={licenceNumber} onChangeText={setLicenceNumber} autoCapitalize="characters" />
          <AppInput label="Licence Expiry (YYYY-MM-DD)" placeholder="2030-05-15" value={licenceExpiry} onChangeText={setLicenceExpiry} />
        </View>

        {/* Section B: Ambulance Details */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.accent }]}>2. Ambulance Details</Text>
          <AppInput
            label="Registration Number / Call Sign *"
            placeholder="e.g. TN-38-AB-1234 or AMB-305"
            value={ambulanceIdentifier}
            onChangeText={setAmbulanceIdentifier}
            autoCapitalize="characters"
          />
          <Text style={[styles.chipLabel, { color: theme.text }]}>Ambulance Type</Text>
          <View style={styles.chipRow}>
            {AMBULANCE_TYPES.map((t) => {
              const active = ambulanceType === t;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => setAmbulanceType(t)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? theme.accent : theme.border,
                      backgroundColor: active ? (isDark ? '#052E16' : '#DCFCE7') : 'transparent',
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: active ? theme.accent : theme.muted }}>
                    {t}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <AppInput label="Service / Provider Name" placeholder="e.g. City Emergency Services" value={providerName} onChangeText={setProviderName} />
          <AppInput label="Ambulance Contact Number" placeholder="+91 98765 00000" value={contactNumber} onChangeText={setContactNumber} keyboardType="phone-pad" />
        </View>

        {/* Section C: Security */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.accent }]}>3. Account Security</Text>
          <AppInput label="Password (min 8 chars) *" placeholder="••••••••" value={password} onChangeText={setPassword} secureTextEntry />
          <AppInput label="Confirm Password *" placeholder="••••••••" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry />
        </View>

        <AppButton
          title="Submit Driver & Unit Registration"
          onPress={handleRegister}
          loading={loading}
          style={{ marginTop: Spacing.sm }}
        />

        <Text style={[styles.note, { color: theme.muted }]}>
          New units remain pending until an administrator reviews and approves verification.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  backButton: { padding: 6 },
  topBarTitle: { fontSize: 15, fontWeight: '700' },
  scrollContent: {
    padding: Spacing.base,
    paddingBottom: Spacing.xxl * 2,
    gap: Spacing.md,
  },
  headerInfo: { alignItems: 'center', marginVertical: Spacing.sm },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  mainTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 13, textAlign: 'center', marginTop: 4, maxWidth: 320 },
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.base,
    gap: Spacing.xs,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  chipLabel: { fontSize: 13, fontWeight: '600', marginTop: 4, marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: 12,
  },
  errorText: { color: '#991B1B', fontSize: 13, fontWeight: '600', flex: 1 },
  note: { fontSize: 12, textAlign: 'center', marginTop: 4 },
});

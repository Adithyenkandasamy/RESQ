import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '../context/AuthContext';
import { Colors } from '../constants/theme';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: Colors.surface },
          headerTintColor: Colors.text,
          contentStyle: { backgroundColor: Colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: 'RESQ Citizen Sign In' }} />
        <Stack.Screen name="register" options={{ title: 'Create Citizen Account' }} />
        <Stack.Screen name="home" options={{ title: 'Request Ambulance' }} />
        <Stack.Screen name="pick-location" options={{ headerShown: false }} />
        <Stack.Screen name="tracking/[id]" options={{ title: 'Live Tracking' }} />
      </Stack>
    </AuthProvider>
  );
}

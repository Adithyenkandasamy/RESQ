import React, { useEffect } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { LoadingState } from '../components/StateViews';

export default function IndexScreen() {
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (user) {
      router.replace('/home');
    } else {
      router.replace('/login');
    }
  }, [user, loading]);

  return <LoadingState message="Starting RESQ Citizen..." />;
}


import { useEffect, useRef, useState } from 'react';
import { View, Animated } from 'react-native';
import { COLORS } from '../theme/colors';
import { Stack } from 'expo-router';

import {
  AuthProvider,
  useAuth,
} from '../context/AuthContext';

import { GymInfoProvider } from '../context/GymInfoContext';
import { PlansProvider } from '../context/PlansContext';
import { SubscriptionProvider } from '../context/SubscriptionContext';

// Welcome is the logged-out entry; protected routes retain role checks.
export const unstable_settings = {
  initialRouteName: 'welcome',
};

function RootNavigator() {
  const {
    isLoggedIn,
    isAdmin,
    isMember,
    loading,
    roleLoading,
  } = useAuth();

  const [startupReady, setStartupReady] = useState(false);
  const [splashFinished, setSplashFinished] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(opacity, { toValue: 1, duration: 650, useNativeDriver: true });
    animation.start();
    const timer = setTimeout(() => setStartupReady(true), 3000);
    return () => { clearTimeout(timer); animation.stop(); };
  }, [opacity]);

  useEffect(() => {
    if (!startupReady || loading || (isLoggedIn && roleLoading) || splashFinished) return;
    const fade = Animated.timing(opacity, { toValue: 0, duration: 350, useNativeDriver: true });
    fade.start(({ finished }) => { if (finished) setSplashFinished(true); });
    return () => fade.stop();
  }, [startupReady, loading, isLoggedIn, roleLoading, opacity, splashFinished]);

  // Wait until authentication and role detection are complete.
  if (!splashFinished || loading || (isLoggedIn && roleLoading)) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.Image source={require('../assets/image/splash-icon.png')} resizeMode="contain" style={{ width: 220, height: 220, opacity: splashFinished ? 1 : opacity }} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>

      {/* Logged-out visitors */}
      <Stack.Protected guard={!isLoggedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>

      {/* Regular members */}
      <Stack.Protected guard={isLoggedIn && isMember}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="details/[id]" />
        <Stack.Screen name="payment/[id]" />
        <Stack.Screen name="receipt/[id]" />
        <Stack.Screen name="edit-profile" />
        <Stack.Screen name="change-password" />
      </Stack.Protected>

      {/* Admin accounts */}
      <Stack.Protected guard={isLoggedIn && isAdmin}>
        <Stack.Screen name="admin" />
      </Stack.Protected>

    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <PlansProvider>
        <GymInfoProvider>
          <SubscriptionProvider>
            <RootNavigator />
          </SubscriptionProvider>
        </GymInfoProvider>
      </PlansProvider>
    </AuthProvider>
  );
}

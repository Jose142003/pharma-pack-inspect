import { useState, useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getPreference } from '../database';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { SplashScreen } from '../components/SplashScreen';
import AuthScreen from '../screens/AuthScreen';
import TutorialScreen from '../screens/TutorialScreen';
import HomeScreen from '../screens/HomeScreen';
import InspectionScreen from '../screens/InspectionScreen';
import SettingsScreen from '../screens/SettingsScreen';
import HistoryScreen from '../screens/HistoryScreen';
import InspectionDetailScreen from '../screens/InspectionDetailScreen';
import LockScreen from '../screens/LockScreen';

const Stack = createNativeStackNavigator();
const INACTIVITY_TIMEOUT = 5 * 60 * 1000;

export default function AppNavigator() {
  const { user, isLoading } = useAuth();
  const { theme, mode } = useTheme();
  const [locked, setLocked] = useState<boolean | null>(null);
  const appState = useRef(AppState.currentState);
  const inactivityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clearInactivityTimer() {
    if (inactivityTimer.current) {
      clearTimeout(inactivityTimer.current);
      inactivityTimer.current = null;
    }
  }

  function startInactivityTimer() {
    clearInactivityTimer();
    inactivityTimer.current = setTimeout(() => {
      checkPin();
    }, INACTIVITY_TIMEOUT);
  }

  async function checkPin() {
    if (!user) { setLocked(null); clearInactivityTimer(); return; }
    try {
      const pin = await getPreference('app_pin');
      setLocked(!!pin);
      if (pin) startInactivityTimer();
    } catch { setLocked(false); }
  }

  useEffect(() => {
    checkPin();
    return clearInactivityTimer;
  }, [user]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (appState.current.match(/active/) && nextState.match(/inactive|background/)) {
        checkPin();
      }
      if (nextState === 'active') {
        startInactivityTimer();
      }
      appState.current = nextState;
    });
    return () => { sub.remove(); clearInactivityTimer(); };
  }, [user]);

  if (isLoading) {
    return <SplashScreen />;
  }

  return (
    <NavigationContainer
      theme={{
        dark: mode === 'dark',
        colors: {
          primary: theme.primary,
          background: theme.background,
          card: theme.surface,
          text: theme.text,
          border: theme.border,
          notification: theme.primary,
        },
        fonts: {
          regular: { fontFamily: 'System', fontWeight: '400' },
          medium: { fontFamily: 'System', fontWeight: '500' },
          bold: { fontFamily: 'System', fontWeight: '700' },
          heavy: { fontFamily: 'System', fontWeight: '800' },
        },
      }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Auth" component={AuthScreen} />
        ) : locked === null ? (
          <Stack.Screen name="SplashLoading">
            {() => <SplashScreen />}
          </Stack.Screen>
        ) : locked ? (
          <Stack.Screen name="Lock">
            {() => <LockScreen onUnlock={() => { setLocked(false); startInactivityTimer(); }} />}
          </Stack.Screen>
        ) : !user.tutorialCompleted ? (
          <Stack.Screen name="Onboarding" component={TutorialScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen
              name="Inspection"
              component={InspectionScreen}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="History"
              component={HistoryScreen}
              options={{
                headerShown: true,
                title: 'Historial',
                headerStyle: { backgroundColor: theme.surface },
                headerTintColor: theme.text,
              }}
            />
            <Stack.Screen
              name="InspectionDetail"
              component={InspectionDetailScreen}
              options={{
                headerShown: true,
                title: 'Detalle',
                headerStyle: { backgroundColor: theme.surface },
                headerTintColor: theme.text,
              }}
            />
            <Stack.Screen
              name="Settings"
              component={SettingsScreen}
              options={{
                headerShown: true,
                title: 'Ajustes',
                headerStyle: { backgroundColor: theme.surface },
                headerTintColor: theme.text,
              }}
            />
            <Stack.Screen
              name="Tutorial"
              component={TutorialScreen}
              options={{ headerShown: false }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

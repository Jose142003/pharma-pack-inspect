import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { getPreference } from '../database';
import { MaterialIcons } from '@expo/vector-icons';
import { useIndustry } from '../context/IndustryContext';
import { useTheme } from '../context/ThemeContext';

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION = 30 * 1000;

export default function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const { theme } = useTheme();
  const { industry } = useIndustry();
  const [pin, setPin] = useState('');
  const [storedPin, setStoredPin] = useState<string | null>(null);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [countdown, setCountdown] = useState(0);

  const isLocked = Date.now() < lockedUntil;
  const hasPin = storedPin !== null;
  const onlyBiometric = !hasPin && biometricAvailable && biometricEnabled;

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    if (!isLocked) {
      setCountdown(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, lockedUntil - Date.now());
      setCountdown(Math.ceil(remaining / 1000));
      if (remaining <= 0) {
        setLockedUntil(0);
        setAttempts(0);
        setError('');
        setPin('');
      }
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [isLocked, lockedUntil]);

  async function loadSettings() {
    try {
      const pinValue = await getPreference('app_pin');
      const bioValue = await getPreference('biometric_enabled');
      setStoredPin(pinValue);
      setBiometricEnabled(bioValue === 'true');

      const compatible = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setBiometricAvailable(compatible && enrolled);
    } catch {} // silently fail on settings load
  }

  async function authenticateBiometric() {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: `Desbloquear ${industry.brandName}`,
        fallbackLabel: 'Usar PIN',
      });
      if (result.success) {
        onUnlock();
      }
    } catch {} // silently fail on auth
  }

  function handlePinSubmit(submittedPin: string) {
    if (submittedPin === storedPin) {
      setAttempts(0);
      onUnlock();
    } else {
      const newAttempts = attempts + 1;
      setAttempts(newAttempts);
      setError(`PIN incorrecto (${newAttempts}/${MAX_ATTEMPTS})`);
      setPin('');
      if (newAttempts >= MAX_ATTEMPTS) {
        setLockedUntil(Date.now() + LOCKOUT_DURATION);
        setError(`Demasiados intentos. Espera 30 segundos.`);
      }
    }
  }

  function handlePinPress(digit: string) {
    if (isLocked) return;
    setError('');
    if (digit === 'back') {
      setPin((p) => p.slice(0, -1));
    } else if (pin.length < 4) {
      const newPin = pin + digit;
      setPin(newPin);
      if (newPin.length === 4) {
        handlePinSubmit(newPin);
      }
    }
  }

  const s = makeStyles(theme);

  return (
    <View style={s.container}>
      <View style={s.lockIcon}>
        <MaterialIcons name="lock" size={48} color={theme.primary} />
      </View>
      <Text style={s.title}>
        {isLocked ? 'Demasiados intentos' : onlyBiometric ? 'Verificación' : 'Ingresa tu PIN'}
      </Text>

      {!isLocked && biometricAvailable && biometricEnabled && (
        <TouchableOpacity
          style={[s.bioButton, onlyBiometric && s.bioButtonLarge]}
          onPress={authenticateBiometric}
          activeOpacity={0.7}
        >
          <MaterialIcons name="fingerprint" size={onlyBiometric ? 48 : 32} color={theme.primary} />
          <Text style={s.bioText}>{onlyBiometric ? 'Toca para usar huella digital' : 'Huella digital'}</Text>
        </TouchableOpacity>
      )}

      {isLocked ? (
        <Text style={s.lockoutText}>
          Espera {countdown} segundos e intenta de nuevo
        </Text>
      ) : onlyBiometric ? null : (
        <>
          <View style={s.dots}>
            {[0, 1, 2, 3].map((i) => (
              <View
                key={i}
                style={[s.dot, pin.length > i && s.dotFilled]}
              />
            ))}
          </View>

          {error ? <Text style={s.error}>{error}</Text> : null}

          <View style={s.keypad}>
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0'].map(
              (digit, i) => {
                if (digit === '') return <View key={i} style={s.keypadSpacer} />;
                return (
                  <TouchableOpacity
                    key={i}
                    style={s.key}
                    onPress={() => handlePinPress(digit)}
                    activeOpacity={0.7}
                  >
                    <Text style={s.keyText}>{digit}</Text>
                  </TouchableOpacity>
                );
              }
            )}
          </View>
        </>
      )}
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 32,
    },
    lockIcon: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: theme.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 24,
    },
    title: {
      fontSize: 18,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 24,
    },
    bioButton: {
      alignItems: 'center',
      marginBottom: 24,
      padding: 12,
    },
    bioButtonLarge: {
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 32,
      borderWidth: 2,
      borderColor: theme.primary,
      marginBottom: 32,
    },
    bioText: {
      fontSize: 14,
      color: theme.primary,
      marginTop: 4,
      fontWeight: '500',
    },
    lockoutText: {
      fontSize: 15,
      color: theme.error,
      fontWeight: '600',
      textAlign: 'center',
      marginTop: 16,
    },
    dots: {
      flexDirection: 'row',
      gap: 16,
      marginBottom: 24,
    },
    dot: {
      width: 16,
      height: 16,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: theme.border,
      backgroundColor: 'transparent',
    },
    dotFilled: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    error: {
      fontSize: 14,
      color: theme.error,
      marginBottom: 16,
    },
    keypad: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      width: 240,
      gap: 8,
    },
    keypadSpacer: {
      width: 72,
      height: 72,
    },
    key: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: theme.surface,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.border,
    },
    keyText: {
      fontSize: 28,
      fontWeight: '500',
      color: theme.text,
    },
  });
}

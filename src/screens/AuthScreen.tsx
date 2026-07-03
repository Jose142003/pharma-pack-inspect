import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function AuthScreen() {
  const { theme } = useTheme();
  const { login, register } = useAuth();

  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit() {
    setError('');

    if (!email.trim() || !password.trim()) {
      setError('Completa todos los campos');
      return;
    }

    if (!isLogin) {
      if (!username.trim()) {
        setError('Ingresa un nombre de usuario');
        return;
      }
      if (password.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden');
        return;
      }
    }

    setLoading(true);
    try {
      const errMsg = isLogin
        ? await login(email.trim(), password)
        : await register(username.trim(), email.trim(), password);

      if (errMsg) setError(errMsg);
    } catch {
      setError('Ocurrió un error inesperado');
    } finally {
      setLoading(false);
    }
  }

  const s = makeStyles(theme);

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior="padding"
    >
      <ScrollView
        contentContainerStyle={s.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.logoSection}>
          <View style={s.logoCircle}>
            <MaterialIcons name="medication" size={48} color={theme.primary} />
          </View>
          <Text style={s.appName}>PharmaPack Inspect</Text>
          <Text style={s.tagline}>
            Inspección inteligente de empaques farmacéuticos
          </Text>
        </View>

        <View style={s.tabRow}>
          <TouchableOpacity
            style={[s.tab, isLogin && s.tabActive]}
            onPress={() => { setIsLogin(true); setError(''); }}
          >
            <Text style={[s.tabText, isLogin && s.tabTextActive]}>Iniciar Sesión</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.tab, !isLogin && s.tabActive]}
            onPress={() => { setIsLogin(false); setError(''); }}
          >
            <Text style={[s.tabText, !isLogin && s.tabTextActive]}>Registrarse</Text>
          </TouchableOpacity>
        </View>

        <View style={s.form}>
          {!isLogin && (
            <View style={s.inputGroup}>
              <MaterialIcons name="person" size={20} color={theme.textSecondary} style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder="Nombre de usuario"
                placeholderTextColor={theme.textSecondary}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
              />
            </View>
          )}

          <View style={s.inputGroup}>
            <MaterialIcons name="email" size={20} color={theme.textSecondary} style={s.inputIcon} />
            <TextInput
              style={s.input}
              placeholder="Correo electrónico"
              placeholderTextColor={theme.textSecondary}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={s.inputGroup}>
            <MaterialIcons name="lock" size={20} color={theme.textSecondary} style={s.inputIcon} />
            <TextInput
              style={s.input}
              placeholder="Contraseña"
              placeholderTextColor={theme.textSecondary}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
              <MaterialIcons
                name={showPassword ? 'visibility-off' : 'visibility'}
                size={20}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {!isLogin && (
            <View style={s.inputGroup}>
              <MaterialIcons name="lock" size={20} color={theme.textSecondary} style={s.inputIcon} />
              <TextInput
                style={s.input}
                placeholder="Confirmar contraseña"
                placeholderTextColor={theme.textSecondary}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
              />
            </View>
          )}

          {error ? (
            <View style={s.errorRow}>
              <MaterialIcons name="error-outline" size={16} color={theme.error} />
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[s.submitButton, loading && s.submitDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={s.submitText}>
                {isLogin ? 'Iniciar Sesión' : 'Crear Cuenta'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    scrollContent: {
      flexGrow: 1,
      justifyContent: 'center',
      padding: 24,
    },
    logoSection: { alignItems: 'center', marginBottom: 32 },
    logoCircle: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: theme.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 16,
    },
    appName: {
      fontSize: 26,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.5,
    },
    tagline: {
      fontSize: 13,
      color: theme.textSecondary,
      textAlign: 'center',
      marginTop: 4,
    },
    tabRow: {
      flexDirection: 'row',
      backgroundColor: theme.border,
      borderRadius: 12,
      padding: 4,
      marginBottom: 24,
    },
    tab: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      alignItems: 'center',
    },
    tabActive: { backgroundColor: theme.primary },
    tabText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    tabTextActive: { color: '#fff' },
    form: { gap: 14 },
    inputGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      paddingHorizontal: 14,
      height: 52,
    },
    inputIcon: { marginRight: 10 },
    input: {
      flex: 1,
      fontSize: 15,
      color: theme.text,
    },
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    errorText: {
      fontSize: 13,
      color: theme.error,
    },
    submitButton: {
      backgroundColor: theme.primary,
      borderRadius: 12,
      height: 52,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 4,
    },
    submitDisabled: { opacity: 0.6 },
    submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  });
}

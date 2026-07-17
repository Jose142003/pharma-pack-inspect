import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ScrollView,
  Switch,
  TextInput,
  Modal,
  Linking,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as LocalAuthentication from 'expo-local-authentication';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { useIndustry } from '../context/IndustryContext';
import { useAuth } from '../context/AuthContext';
import { INDUSTRIES } from '../constants/industries';
import { savePreference, getPreference, deletePreference, deleteAllInspections, getDaysUntilExpiry, cancelSubscription } from '../database';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export default function SettingsScreen({ navigation }: Props) {
  const { theme, mode, setMode } = useTheme();
  const { industry, industryId, setIndustryId } = useIndustry();
  const { user, updateProfile, logout, deleteAccount, changePassword, inspectionCount, refreshInspectionCount, teamMembers } = useAuth();
  const [historyCount, setHistoryCount] = useState(0);
  const [lockEnabled, setLockEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [pinModal, setPinModal] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [passwordModal, setPasswordModal] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingUsername, setEditingUsername] = useState('');
  const [editingEmail, setEditingEmail] = useState('');
  const [subscriptionDays, setSubscriptionDays] = useState<number | null>(null);

  useEffect(() => {
    if (user) {
      setEditingUsername(user.username);
      setEditingEmail(user.email);
    }
  }, [user]);

  useEffect(() => {
    setHistoryCount(inspectionCount);
  }, [inspectionCount]);

  useEffect(() => {
    if (user?.accountType === 'empresa') {
      getDaysUntilExpiry(user.id).then(setSubscriptionDays).catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    (async () => {
      try {
        const pin = await getPreference('app_pin');
        setLockEnabled(pin !== null);
        const bio = await getPreference('biometric_enabled');
        setBiometricEnabled(bio === 'true');
        const h = await LocalAuthentication.hasHardwareAsync();
        const e = await LocalAuthentication.isEnrolledAsync();
        setBiometricAvailable(h && e);
      } catch {}
    })();
  }, []);

  async function saveProfileChanges() {
    if (!user) return;
    const trimmedUser = editingUsername.trim();
    const trimmedEmail = editingEmail.trim();
    if (!trimmedUser || !trimmedEmail) return;
    try {
      await updateProfile({ username: trimmedUser, email: trimmedEmail });
    } catch {
      Alert.alert('Error', 'No se pudo actualizar el perfil');
    }
  }

  async function pickProfilePhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
      });

      if (!result.canceled && result.assets[0]) {
        setSaving(true);
        await updateProfile({ profilePhoto: result.assets[0].uri });
      }
    } catch {
      Alert.alert('Error', 'No se pudo actualizar la foto de perfil');
    } finally {
      setSaving(false);
    }
  }

  function confirmLogout() {
    Alert.alert('Cerrar Sesión', '¿Estás seguro de que quieres cerrar sesión?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar Sesión', style: 'destructive', onPress: () => { logout().catch(() => {}); } },
    ]);
  }

  function confirmDeleteAccount() {
    Alert.alert(
      'Eliminar Cuenta',
      'Esta acción eliminará todos tus datos. ¿Estás seguro?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => { deleteAccount().catch(() => {}); },
        },
      ]
    );
  }

  async function toggleLock(value: boolean) {
    try {
      if (value) {
        setLockEnabled(true);
        setPinModal(true);
      } else {
        await deletePreference('app_pin');
        setLockEnabled(false);
      }
    } catch {
      Alert.alert('Error', 'No se pudo cambiar la configuración de bloqueo');
    }
  }

  async function toggleBiometric(value: boolean) {
    try {
      if (value) {
        await savePreference('biometric_enabled', 'true');
        if (user) await savePreference('biometric_user_id', user.id);
      } else {
        await deletePreference('biometric_enabled');
        await deletePreference('biometric_user_id');
      }
      setBiometricEnabled(value);
    } catch {
      Alert.alert('Error', 'No se pudo cambiar la configuración biométrica');
    }
  }

  async function savePin() {
    if (newPin.length !== 4 || saving) return;
    setSaving(true);
    try {
      await savePreference('app_pin', newPin);
      setLockEnabled(true);
      setPinModal(false);
      setNewPin('');
    } catch {
      Alert.alert('Error', 'No se pudo guardar el PIN');
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword() {
    if (!currentPw || !newPw) {
      Alert.alert('Error', 'Completa todos los campos');
      return;
    }
    if (newPw.length < 6) {
      Alert.alert('Error', 'La nueva contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (newPw !== confirmPw) {
      Alert.alert('Error', 'Las contraseñas no coinciden');
      return;
    }
    try {
      const err = await changePassword(currentPw, newPw);
      if (err) {
        Alert.alert('Error', err);
      } else {
        Alert.alert('Éxito', 'Contraseña actualizada correctamente');
        setPasswordModal(false);
        setCurrentPw('');
        setNewPw('');
        setConfirmPw('');
      }
    } catch {
      Alert.alert('Error', 'Ocurrió un error al cambiar la contraseña');
    }
  }

  async function clearAllHistory() {
    if (!user) return;
    Alert.alert('Borrar historial', '¿Eliminar todas las inspecciones guardadas?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAllInspections(user.id);
            setHistoryCount(0);
            refreshInspectionCount().catch(() => {});
          } catch {
            Alert.alert('Error', 'No se pudo borrar el historial');
          }
        },
      },
    ]);
  }

  const s = makeStyles(theme);

  return (
      <ScrollView style={s.container} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={s.profileSection}>
        <TouchableOpacity onPress={pickProfilePhoto} disabled={saving}>
          {user?.profilePhoto ? (
            <Image source={{ uri: user.profilePhoto }} style={s.avatar} />
          ) : (
            <View style={s.avatarPlaceholder}>
              <MaterialIcons name="person" size={40} color={theme.primary} />
              <View style={s.editBadge}>
                <MaterialIcons name="camera-alt" size={14} color="#fff" />
              </View>
            </View>
          )}
        </TouchableOpacity>
        <View style={s.editableNameRow}>
          <TextInput
            style={s.editableName}
            value={editingUsername}
            onChangeText={setEditingUsername}
            onBlur={saveProfileChanges}
            placeholder="Nombre de usuario"
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
          />
          <TouchableOpacity onPress={() => setEditingUsername(user?.username || '')}>
            <MaterialIcons name="edit" size={18} color={theme.primary} />
          </TouchableOpacity>
        </View>
        <View style={s.editableNameRow}>
          <TextInput
            style={s.editableName}
            value={editingEmail}
            onChangeText={setEditingEmail}
            onBlur={saveProfileChanges}
            placeholder="Correo electrónico"
            placeholderTextColor={theme.textSecondary}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <TouchableOpacity onPress={() => setEditingEmail(user?.email || '')}>
            <MaterialIcons name="edit" size={18} color={theme.primary} />
          </TouchableOpacity>
        </View>
        <Text style={s.memberSince}>
          Miembro desde{' '}
          {user?.createdAt
            ? new Date(user.createdAt).toLocaleDateString('es-ES', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })
            : ''}
        </Text>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Estadísticas</Text>
        <View style={s.statsRow}>
          <View style={s.statCard}>
            <MaterialIcons name="camera-alt" size={28} color={theme.primary} />
            <Text style={s.statNumber}>{historyCount}</Text>
            <Text style={s.statLabel}>Inspecciones</Text>
          </View>
          <View style={s.statCard}>
            <MaterialIcons name="check-circle" size={28} color={theme.success} />
            <Text style={s.statNumber}>{user?.tutorialCompleted ? '1' : '0'}</Text>
            <Text style={s.statLabel}>Tutorial</Text>
          </View>
          <View style={s.statCard}>
            <MaterialIcons name="calendar-today" size={28} color={theme.primary} />
            <Text style={s.statNumber}>2.1.0</Text>
            <Text style={s.statLabel}>Versión</Text>
          </View>
        </View>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Apariencia</Text>

        <View style={s.settingRow}>
          <View style={s.settingInfo}>
            <MaterialIcons name="dark-mode" size={22} color={theme.text} />
            <Text style={s.settingLabel}>Modo Oscuro</Text>
          </View>
          <Switch
            value={mode === 'dark'}
            onValueChange={(val) => setMode(val ? 'dark' : 'light')}
            trackColor={{ false: theme.border, true: theme.primary }}
            thumbColor="#fff"
          />
        </View>

        <View style={s.colorOptions}>
          {(['light', 'dark'] as ThemeMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              style={[
                s.colorOption,
                mode === m && s.colorOptionActive,
              ]}
              onPress={() => setMode(m)}
            >
              <View
                style={[
                  s.colorPreview,
                  { backgroundColor: m === 'light' ? '#F8FAFC' : '#0F172A' },
                ]}
              />
              <Text
                style={[
                  s.colorLabel,
                  mode === m && s.colorLabelActive,
                ]}
              >
                {m === 'light' ? 'Claro' : 'Oscuro'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Industria</Text>
        {INDUSTRIES.map((ind) => (
          <TouchableOpacity
            key={ind.id}
            style={[s.industryOption, industryId === ind.id && s.industryOptionActive]}
            onPress={() => setIndustryId(ind.id)}
          >
            <MaterialIcons
              name={ind.icon as any}
              size={24}
              color={industryId === ind.id ? theme.primary : theme.textSecondary}
            />
            <View style={s.industryInfo}>
              <Text style={[s.industryName, industryId === ind.id && s.industryNameActive]}>
                {ind.name}
              </Text>
              <Text style={s.industryDesc}>{ind.description}</Text>
            </View>
            {industryId === ind.id && (
              <MaterialIcons name="check-circle" size={20} color={theme.primary} />
            )}
          </TouchableOpacity>
        ))}
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Seguridad</Text>

        <View style={s.settingRow}>
          <View style={s.settingInfo}>
            <MaterialIcons name="lock" size={22} color={theme.text} />
            <Text style={s.settingLabel}>Bloqueo con PIN</Text>
          </View>
          <Switch
            value={lockEnabled}
            onValueChange={toggleLock}
            trackColor={{ false: theme.border, true: theme.primary }}
            thumbColor="#fff"
          />
        </View>

        {biometricAvailable && (
          <View style={[s.settingRow, { marginTop: 8 }]}>
            <View style={s.settingInfo}>
              <MaterialIcons name="fingerprint" size={22} color={theme.text} />
              <Text style={s.settingLabel}>Huella digital</Text>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={toggleBiometric}
              trackColor={{ false: theme.border, true: theme.primary }}
              thumbColor="#fff"
            />
          </View>
        )}

        <TouchableOpacity
          style={s.menuRow}
          onPress={() => setPasswordModal(true)}
        >
          <MaterialIcons name="password" size={22} color={theme.text} />
          <Text style={s.menuLabel}>Cambiar Contraseña</Text>
          <MaterialIcons name="chevron-right" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Historial</Text>

        <TouchableOpacity
          style={s.menuRow}
          onPress={() => navigation.navigate('History')}
        >
          <MaterialIcons name="history" size={22} color={theme.text} />
          <Text style={s.menuLabel}>Ver Historial</Text>
          <View style={s.badgeSmall}>
            <Text style={s.badgeSmallText}>{historyCount}</Text>
          </View>
          <MaterialIcons name="chevron-right" size={22} color={theme.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity style={s.menuRow} onPress={clearAllHistory}>
          <MaterialIcons name="delete-sweep" size={22} color={theme.error} />
          <Text style={[s.menuLabel, { color: theme.error }]}>
            Borrar Historial
          </Text>
        </TouchableOpacity>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Cuenta</Text>

        <View style={s.accountTypeRow}>
          <MaterialIcons
            name={user?.accountType === 'empresa' ? 'business' : 'person'}
            size={22}
            color={theme.primary}
          />
          <View style={s.accountTypeInfo}>
            <Text style={s.accountTypeValue}>
              {user?.accountType === 'empresa' ? 'Empresa' : 'Personal'}
            </Text>
            <Text style={s.accountTypeDesc}>
              {user?.accountType === 'empresa'
                ? subscriptionDays !== null
                  ? subscriptionDays > 0
                    ? `Suscripción activa — ${subscriptionDays} días restantes`
                    : 'Suscripción vencida'
                  : 'Suscripción activa'
                : 'Uso personal gratuito'}
            </Text>
          </View>
          {user?.accountType === 'empresa' && subscriptionDays !== null && subscriptionDays <= 30 && (
            <TouchableOpacity
              onPress={() => navigation.navigate('Subscription')}
              style={{ padding: 8 }}
            >
              <MaterialIcons name="payment" size={22} color={theme.primary} />
            </TouchableOpacity>
          )}
        </View>

        {user?.accountType === 'empresa' && (
          <TouchableOpacity style={s.menuRow} onPress={() => navigation.navigate('Subscription')}>
            <MaterialIcons name="payment" size={22} color={theme.text} />
            <Text style={s.menuLabel}>
              {subscriptionDays !== null && subscriptionDays > 0
                ? `Renovar suscripción (${subscriptionDays} días)`
                : 'Gestionar suscripción'}
            </Text>
            <MaterialIcons name="chevron-right" size={22} color={theme.textSecondary} />
          </TouchableOpacity>
        )}

        {user?.accountType === 'empresa' && !user.parentUserId && (
          <TouchableOpacity style={s.menuRow} onPress={() => navigation.navigate('TeamManagement')}>
            <MaterialIcons name="group" size={22} color={theme.text} />
            <Text style={s.menuLabel}>Gestionar Equipo</Text>
            <View style={s.badgeSmall}>
              <Text style={s.badgeSmallText}>{teamMembers.length}</Text>
            </View>
            <MaterialIcons name="chevron-right" size={22} color={theme.textSecondary} />
          </TouchableOpacity>
        )}

        <TouchableOpacity style={s.menuRow} onPress={pickProfilePhoto}>
          <MaterialIcons name="photo-camera" size={22} color={theme.text} />
          <Text style={s.menuLabel}>Cambiar Foto de Perfil</Text>
          <MaterialIcons name="chevron-right" size={22} color={theme.textSecondary} />
        </TouchableOpacity>

        <TouchableOpacity style={s.menuRow} onPress={confirmLogout}>
          <MaterialIcons name="logout" size={22} color={theme.error} />
          <Text style={[s.menuLabel, { color: theme.error }]}>
            Cerrar Sesión
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.menuRow} onPress={confirmDeleteAccount}>
          <MaterialIcons name="delete-forever" size={22} color={theme.error} />
          <Text style={[s.menuLabel, { color: theme.error }]}>
            Eliminar Cuenta
          </Text>
        </TouchableOpacity>
      </View>

      <View style={s.section}>
        <Text style={s.sectionTitle}>Acerca de</Text>
        <View style={s.menuRow}>
          <MaterialIcons name="info" size={22} color={theme.text} />
          <Text style={s.menuLabel}>Versión</Text>
           <Text style={s.versionText}>2.1.0</Text>
        </View>
        <TouchableOpacity style={s.menuRow} onPress={() => Linking.openURL('mailto:soporte@pharmapackinspect.com')}>
          <MaterialIcons name="email" size={22} color={theme.text} />
          <Text style={s.menuLabel}>Contacto</Text>
          <Text style={s.versionText}>soporte@pharmapackinspect.com</Text>
          <MaterialIcons name="chevron-right" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* PIN Modal */}
      <Modal visible={pinModal} transparent animationType="fade" onRequestClose={() => { setPinModal(false); setNewPin(''); setLockEnabled(false); }}>
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <Text style={s.modalTitle}>Crear PIN de 4 dígitos</Text>
            <TextInput
              style={s.pinInput}
              keyboardType="number-pad"
              maxLength={4}
              secureTextEntry
              value={newPin}
              onChangeText={setNewPin}
              placeholder="****"
              placeholderTextColor={theme.textSecondary}
            />
            <View style={s.modalButtons}>
              <TouchableOpacity
                style={s.modalCancel}
                onPress={() => { setPinModal(false); setNewPin(''); setLockEnabled(false); }}
                activeOpacity={0.7}
              >
                <Text style={s.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalConfirm, (newPin.length !== 4 || saving) && { opacity: 0.5 }]}
                onPress={savePin}
                disabled={newPin.length !== 4 || saving}
                activeOpacity={0.7}
              >
                <Text style={s.modalConfirmText}>{saving ? 'Guardando...' : 'Guardar'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Password Modal */}
      <Modal visible={passwordModal} transparent animationType="fade">
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <Text style={s.modalTitle}>Cambiar Contraseña</Text>
            <TextInput
              style={s.modalInput}
              placeholder="Contraseña actual"
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              value={currentPw}
              onChangeText={setCurrentPw}
            />
            <TextInput
              style={s.modalInput}
              placeholder="Nueva contraseña (6+ caracteres)"
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              value={newPw}
              onChangeText={setNewPw}
            />
            <TextInput
              style={s.modalInput}
              placeholder="Confirmar nueva contraseña"
              placeholderTextColor={theme.textSecondary}
              secureTextEntry
              value={confirmPw}
              onChangeText={setConfirmPw}
            />
            <View style={s.modalButtons}>
              <TouchableOpacity
                style={s.modalCancel}
                onPress={() => { setPasswordModal(false); setCurrentPw(''); setNewPw(''); setConfirmPw(''); }}
              >
                <Text style={s.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.modalConfirm} onPress={handleChangePassword}>
                <Text style={s.modalConfirmText}>Cambiar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    content: { paddingBottom: 40 },
    profileSection: {
      alignItems: 'center',
      paddingVertical: 32,
      paddingHorizontal: 24,
      backgroundColor: theme.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    avatar: {
      width: 96,
      height: 96,
      borderRadius: 48,
      borderWidth: 3,
      borderColor: theme.primary,
    },
    avatarPlaceholder: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: theme.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 3,
      borderColor: theme.primary,
    },
    editBadge: {
      position: 'absolute',
      bottom: 0,
      right: 0,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: theme.primary,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: theme.surface,
    },
    editableNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
      gap: 8,
    },
    editableName: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
      textAlign: 'center',
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      paddingVertical: 4,
      paddingHorizontal: 8,
      minWidth: 180,
    },
    memberSince: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 8,
    },
    section: {
      marginTop: 24,
      paddingHorizontal: 20,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 12,
    },
    settingRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 16,
      borderWidth: 1,
      borderColor: theme.border,
    },
    settingInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    settingLabel: {
      fontSize: 15,
      color: theme.text,
      fontWeight: '500',
    },
    colorOptions: {
      flexDirection: 'row',
      gap: 12,
      marginTop: 12,
    },
    colorOption: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 14,
      borderWidth: 2,
      borderColor: theme.border,
    },
    colorOptionActive: {
      borderColor: theme.primary,
    },
    colorPreview: {
      width: 32,
      height: 32,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
    },
    colorLabel: {
      fontSize: 14,
      color: theme.textSecondary,
      fontWeight: '600',
    },
    colorLabelActive: {
      color: theme.primary,
    },
    menuRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 16,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: theme.border,
      gap: 12,
    },
    menuLabel: {
      flex: 1,
      fontSize: 15,
      color: theme.text,
      fontWeight: '500',
    },
    versionText: {
      fontSize: 14,
      color: theme.textSecondary,
    },
    statsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    statCard: {
      flex: 1,
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: theme.border,
      gap: 4,
    },
    statNumber: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.text,
    },
    statLabel: {
      fontSize: 11,
      color: theme.textSecondary,
      fontWeight: '500',
    },
    badgeSmall: {
      minWidth: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: theme.primary,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 8,
    },
    badgeSmallText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#fff',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: theme.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 32,
    },
    modalContent: {
      width: '100%',
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 24,
      gap: 16,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.text,
      textAlign: 'center',
    },
    modalInput: {
      backgroundColor: theme.background,
      borderRadius: 12,
      padding: 14,
      fontSize: 15,
      color: theme.text,
      borderWidth: 1,
      borderColor: theme.border,
    },
    pinInput: {
      backgroundColor: theme.background,
      borderRadius: 12,
      padding: 14,
      fontSize: 28,
      color: theme.text,
      textAlign: 'center',
      letterSpacing: 16,
      borderWidth: 1,
      borderColor: theme.border,
    },
    modalButtons: {
      flexDirection: 'row',
      gap: 12,
    },
    modalCancel: {
      flex: 1,
      padding: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: 'center',
    },
    modalCancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    modalConfirm: {
      flex: 1,
      padding: 14,
      borderRadius: 12,
      backgroundColor: theme.primary,
      alignItems: 'center',
    },
    modalConfirmText: {
      fontSize: 15,
      fontWeight: '600',
      color: '#fff',
    },
    industryOption: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 16,
      marginBottom: 8,
      borderWidth: 2,
      borderColor: theme.border,
      gap: 12,
    },
    industryOptionActive: {
      borderColor: theme.primary,
    },
    industryInfo: {
      flex: 1,
    },
    industryName: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.text,
    },
    industryNameActive: {
      color: theme.primary,
    },
    industryDesc: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 2,
    },
    accountTypeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 16,
      marginBottom: 12,
      gap: 14,
      borderWidth: 1,
      borderColor: theme.border,
    },
    accountTypeInfo: {
      flex: 1,
    },
    accountTypeValue: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.text,
    },
    accountTypeDesc: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 2,
    },
  });
}

import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function TeamManagementScreen() {
  const { theme } = useTheme();
  const { user, teamMembers, addTeamMember, removeTeamMember, refreshTeamMembers } = useAuth();
  const [showAddModal, setShowAddModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const maxMembers = 5;
  const remaining = maxMembers - teamMembers.length;

  async function handleAddMember() {
    if (!newUsername.trim() || !newEmail.trim() || !newPassword.trim()) {
      Alert.alert('Error', 'Completa todos los campos');
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert('Error', 'La contraseña debe tener al menos 6 caracteres');
      return;
    }

    setSaving(true);
    try {
      const error = await addTeamMember(newUsername.trim(), newEmail.trim(), newPassword);
      if (error) {
        Alert.alert('Error', error);
      } else {
        setShowAddModal(false);
        setNewUsername('');
        setNewEmail('');
        setNewPassword('');
        Alert.alert('Éxito', 'Miembro agregado correctamente');
      }
    } catch {
      Alert.alert('Error', 'No se pudo agregar el miembro');
    } finally {
      setSaving(false);
    }
  }

  function confirmRemove(member: { id: string; username: string }) {
    Alert.alert(
      'Eliminar miembro',
      `¿Eliminar a ${member.username} y todas sus inspecciones?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeTeamMember(member.id);
            } catch {
              Alert.alert('Error', 'No se pudo eliminar el miembro');
            }
          },
        },
      ]
    );
  }

  const s = makeStyles(theme);

  return (
    <ScrollView style={s.container} contentContainerStyle={s.content}>
      <View style={s.headerCard}>
        <MaterialIcons name="group" size={40} color={theme.primary} />
        <Text style={s.headerTitle}>Equipo de Inspectores</Text>
        <Text style={s.headerSubtitle}>
          {teamMembers.length} de {maxMembers} miembros
        </Text>
        <View style={s.progressBar}>
          <View style={[s.progressFill, { width: `${(teamMembers.length / maxMembers) * 100}%` }]} />
        </View>
      </View>

      {teamMembers.length === 0 ? (
        <View style={s.emptyCard}>
          <MaterialIcons name="person-add" size={48} color={theme.textSecondary} />
          <Text style={s.emptyTitle}>Sin miembros aún</Text>
          <Text style={s.emptyText}>
            Agrega inspectores a tu equipo para que puedan realizar inspecciones de forma independiente.
          </Text>
        </View>
      ) : (
        teamMembers.map((member) => (
          <View key={member.id} style={s.memberCard}>
            <View style={s.memberAvatar}>
              <MaterialIcons name="person" size={28} color={theme.primary} />
            </View>
            <View style={s.memberInfo}>
              <Text style={s.memberName}>{member.username}</Text>
              <Text style={s.memberEmail}>{member.email}</Text>
              <Text style={s.memberStats}>
                {member.inspection_count} inspecciones · {member.role === 'admin' ? 'Admin' : 'Inspector'}
              </Text>
            </View>
            <TouchableOpacity
              style={s.removeBtn}
              onPress={() => confirmRemove(member)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="delete-outline" size={22} color={theme.error} />
            </TouchableOpacity>
          </View>
        ))
      )}

      {remaining > 0 && (
        <TouchableOpacity
          style={[s.addButton, saving && { opacity: 0.6 }]}
          onPress={() => setShowAddModal(true)}
          disabled={saving}
        >
          <MaterialIcons name="person-add" size={22} color="#fff" />
          <Text style={s.addButtonText}>Agregar Miembro ({remaining} restantes)</Text>
        </TouchableOpacity>
      )}

      <Modal visible={showAddModal} transparent animationType="fade">
        <View style={s.modalOverlay}>
          <View style={s.modalContent}>
            <Text style={s.modalTitle}>Agregar Inspector</Text>
            <TextInput
              style={s.modalInput}
              placeholder="Nombre de usuario"
              placeholderTextColor={theme.textSecondary}
              value={newUsername}
              onChangeText={setNewUsername}
              autoCapitalize="none"
            />
            <TextInput
              style={s.modalInput}
              placeholder="Correo electrónico"
              placeholderTextColor={theme.textSecondary}
              value={newEmail}
              onChangeText={setNewEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <TextInput
              style={s.modalInput}
              placeholder="Contraseña (6+ caracteres)"
              placeholderTextColor={theme.textSecondary}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
            />
            <View style={s.modalButtons}>
              <TouchableOpacity
                style={s.modalCancel}
                onPress={() => {
                  setShowAddModal(false);
                  setNewUsername('');
                  setNewEmail('');
                  setNewPassword('');
                }}
              >
                <Text style={s.modalCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalConfirm, saving && { opacity: 0.6 }]}
                onPress={handleAddMember}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={s.modalConfirmText}>Agregar</Text>
                )}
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
    headerCard: {
      alignItems: 'center',
      paddingVertical: 32,
      paddingHorizontal: 24,
      backgroundColor: theme.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      marginBottom: 24,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.text,
      marginTop: 12,
    },
    headerSubtitle: {
      fontSize: 14,
      color: theme.textSecondary,
      marginTop: 4,
    },
    progressBar: {
      width: '100%',
      height: 6,
      backgroundColor: theme.border,
      borderRadius: 3,
      marginTop: 16,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      backgroundColor: theme.primary,
      borderRadius: 3,
    },
    emptyCard: {
      alignItems: 'center',
      padding: 40,
      marginHorizontal: 20,
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.border,
      borderStyle: 'dashed',
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: theme.text,
      marginTop: 16,
    },
    emptyText: {
      fontSize: 14,
      color: theme.textSecondary,
      textAlign: 'center',
      marginTop: 8,
      lineHeight: 20,
    },
    memberCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.surface,
      borderRadius: 12,
      padding: 16,
      marginHorizontal: 20,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: theme.border,
      gap: 12,
    },
    memberAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: theme.primaryLight,
      justifyContent: 'center',
      alignItems: 'center',
    },
    memberInfo: {
      flex: 1,
    },
    memberName: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
    },
    memberEmail: {
      fontSize: 13,
      color: theme.textSecondary,
      marginTop: 2,
    },
    memberStats: {
      fontSize: 12,
      color: theme.textSecondary,
      marginTop: 4,
    },
    removeBtn: {
      padding: 8,
    },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.primary,
      borderRadius: 12,
      padding: 16,
      marginHorizontal: 20,
      marginTop: 8,
      gap: 10,
    },
    addButtonText: {
      fontSize: 16,
      fontWeight: '600',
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
  });
}

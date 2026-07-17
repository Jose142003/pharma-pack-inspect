import { useState, useEffect, useRef } from 'react';
import {
  View, Text, TextInput, FlatList, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useIndustry } from '../context/IndustryContext';
import { getMessages, subscribeToMessages, sendMessage, ChatMessage } from '../services/chat';
import { hexToRgba } from '../utils/colorUtils';

import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types/navigation';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
};

export default function ChatScreen({ navigation }: Props) {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { industry } = useIndustry();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const flatList = useRef<FlatList>(null);
  const loadedRef = useRef(false);
  const s = makeStyles(theme);

  useEffect(() => {
    loadMessages();
    const sub = subscribeToMessages((msg) => {
      if (loadedRef.current) {
        setMessages((prev) => {
          if (msg.id && prev.some(m => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
    });
    return () => { sub.unsubscribe(); };
  }, []);

  async function loadMessages() {
    try {
      const msgs = await getMessages();
      setMessages(msgs);
      loadedRef.current = true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert('Error', 'No se pudieron cargar las notas.\n\n' + msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || !user) return;
    setInput('');
    try {
      await sendMessage({
        user_id: user.id,
        user_name: user.username,
        content: text,
        type: 'message',
      });
    } catch {
      Alert.alert('Error', 'No se pudo enviar el mensaje');
    }
  }

  function renderItem({ item }: { item: ChatMessage }) {
    const isOwn = item.user_id === user?.id;
    return (
      <View style={[s.msgRow, isOwn ? s.msgRowOwn : s.msgRowOther]}>
        {!isOwn && <Text style={s.msgUser}>{item.user_name}</Text>}
        <View style={[s.msgBubble, isOwn ? s.msgBubbleOwn : s.msgBubbleOther]}>
          {item.type === 'report' && item.report ? (
            <View style={s.reportCard}>
              <MaterialIcons name="assignment" size={20} color={theme.primary} />
              <Text style={s.reportTitle}>Reporte de Inspección</Text>
              <View style={s.reportRow}>
                <Text style={s.reportLabel}>{industry.productLabel}:</Text>
                <Text style={s.reportValue}>{item.report.medicine_name}</Text>
              </View>
              <View style={s.reportRow}>
                <Text style={s.reportLabel}>{industry.locationLabel}:</Text>
                <Text style={s.reportValue}>{item.report.pharmacy}</Text>
              </View>
              {item.report.location ? (
                <View style={s.reportRow}>
                  <Text style={s.reportLabel}>Ubicación:</Text>
                  <Text style={s.reportValue}>{item.report.location}</Text>
                </View>
              ) : null}
              <View style={s.reportRow}>
                <Text style={s.reportLabel}>Estado:</Text>
                <View style={[s.statusBadge, { backgroundColor: item.report.status === 'good' ? '#16a34a' : '#dc2626' }]}>
                  <Text style={s.statusText}>
                    {item.report.status === 'good' ? 'Buen estado' : 'Mal estado'}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <Text style={[s.msgText, isOwn ? s.msgTextOwn : s.msgTextOther]}>
              {item.content}
            </Text>
          )}
          <Text style={[s.msgTime, isOwn ? s.msgTimeOwn : s.msgTimeOther]}>
            {item.created_at ? new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <View style={s.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <MaterialIcons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={s.headerTitle}>Notas</Text>
        <TouchableOpacity onPress={() => navigation.navigate('NoteReport')}>
          <MaterialIcons name="note-add" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <FlatList
        ref={flatList}
        data={messages}
        keyExtractor={(item) => item.id ?? String(Math.random())}
        renderItem={renderItem}
        contentContainerStyle={s.list}
        onContentSizeChange={() => flatList.current?.scrollToEnd()}
        refreshing={loading}
        onRefresh={loadMessages}
      />

      <View style={s.inputBar}>
        <TextInput
          style={s.input}
          value={input}
          onChangeText={setInput}
          placeholder="Escribe un mensaje..."
          placeholderTextColor={theme.textSecondary}
          multiline
        />
        <TouchableOpacity onPress={handleSend} style={s.sendBtn}>
          <MaterialIcons name="send" size={22} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

function makeStyles(theme: ReturnType<typeof useTheme>['theme']) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.background },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingTop: 50, paddingBottom: 12,
      backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border,
    },
    headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: theme.text, marginLeft: 12 },
    list: { padding: 16, paddingBottom: 8 },
    msgRow: { marginBottom: 12 },
    msgRowOwn: { alignItems: 'flex-end' },
    msgRowOther: { alignItems: 'flex-start' },
    msgUser: { fontSize: 12, color: theme.textSecondary, marginBottom: 2, marginLeft: 4 },
    msgBubble: { maxWidth: '80%', borderRadius: 12, padding: 10 },
    msgBubbleOwn: { backgroundColor: theme.primary, borderBottomRightRadius: 4 },
    msgBubbleOther: { backgroundColor: theme.surface, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: theme.border },
    msgText: { fontSize: 15, lineHeight: 20 },
    msgTextOwn: { color: '#fff' },
    msgTextOther: { color: theme.text },
    msgTime: { fontSize: 11, marginTop: 4 },
    msgTimeOwn: { color: 'rgba(255,255,255,0.7)', textAlign: 'right' },
    msgTimeOther: { color: theme.textSecondary, textAlign: 'right' },
    inputBar: {
      flexDirection: 'row', alignItems: 'flex-end',
      paddingHorizontal: 12, paddingVertical: 8,
      paddingBottom: Platform.OS === 'android' ? 16 : 8,
      backgroundColor: theme.surface, borderTopWidth: 1, borderTopColor: theme.border,
    },
    input: {
      flex: 1, borderWidth: 1, borderColor: theme.border, borderRadius: 20,
      paddingHorizontal: 16, paddingVertical: 10, maxHeight: 120,
      fontSize: 15, color: theme.text, backgroundColor: theme.background,
      minHeight: 44,
    },
    sendBtn: {
      width: 40, height: 40, borderRadius: 20,
      backgroundColor: theme.primary, justifyContent: 'center', alignItems: 'center',
      marginLeft: 8,
    },
    reportCard: {
      backgroundColor: hexToRgba(theme.primary, 0.08),
      borderRadius: 8, padding: 10,
    },
    reportTitle: { fontSize: 13, fontWeight: '600', color: theme.primary, marginTop: 4, marginBottom: 8 },
    reportRow: { flexDirection: 'row', marginBottom: 4 },
    reportLabel: { fontSize: 12, color: theme.textSecondary, width: 90 },
    reportValue: { fontSize: 12, color: theme.text, flex: 1, fontWeight: '500' },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, alignSelf: 'flex-start' },
    statusText: { fontSize: 11, color: '#fff', fontWeight: '600' },
  });
}

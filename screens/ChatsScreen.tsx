import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import UserAvatar from '../components/UserAvatar';
import EmptyState from '../components/EmptyState';
import { ContentStackParamList } from '../navigation/types';
import { useAuth } from '../hooks/use-auth';
import { trpc } from '../lib/trpc';
import { MockUser } from '../types/social';
import { formatRelativeTime } from '../lib/format';
import { colors, fontSizes, radius, spacing } from '../lib/theme';

type Nav = NativeStackNavigationProp<ContentStackParamList>;

export default function ChatsScreen() {
  const navigation = useNavigation<Nav>();
  const { user: authUser } = useAuth();
  const conversationsQuery = trpc.social.conversations.useQuery(undefined, { enabled: Boolean(authUser), retry: 1, refetchInterval: 5000 });
  const [query, setQuery] = useState('');

  const newFollowers = useMemo<MockUser[]>(() => [], []);

  const conversationRows = useMemo<Array<{ user: MockUser; convo: { unread: number }; lastMessage: { sender: string; text?: string; createdAt: number } }>>(
    () => (conversationsQuery.data ?? []).filter((item) => Boolean(item.lastMessage)).map((item) => ({
      user: {
        id: `remote-${item.otherUserId}`,
        username: item.otherUser.username ?? `user${item.otherUserId}`,
        displayName: item.otherUser.name ?? item.otherUser.username ?? 'Blinkr user',
        bio: item.otherUser.bio ?? '',
        avatarUrl: item.otherUser.avatarUrl,
        avatarColor: colors.accent,
        favoriteGenre: '',
        followsYou: false,
      },
      convo: { unread: item.unreadCount },
      lastMessage: {
        sender: item.lastMessage?.senderId === Number(authUser?.id) ? 'me' : 'them',
        text: item.lastMessage?.text ?? (item.lastMessage?.mediaType ? `Sent ${item.lastMessage.mediaType}` : ''),
        createdAt: item.lastMessage ? new Date(item.lastMessage.createdAt).getTime() : new Date(item.updatedAt).getTime(),
      },
    })),
    [conversationsQuery.data, authUser?.id]
  );

  const q = query.trim().toLowerCase();
  const filteredRows = q
    ? conversationRows.filter(
        (r) => r.user.displayName.toLowerCase().includes(q) || r.user.username.toLowerCase().includes(q)
      )
    : conversationRows;
  const openConversation = (user: MockUser) => navigation.navigate('Conversation', { userId: user.id });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Chats</Text>

      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search people"
          placeholderTextColor={colors.textFaint}
          value={query}
          onChangeText={setQuery}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={16} color={colors.textFaint} />
          </Pressable>
        )}
      </View>

      <FlatList
        data={filteredRows}
        keyExtractor={(row) => row.user.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={filteredRows.length > 0 ? <Text style={[styles.sectionTitle, { marginHorizontal: spacing.lg, marginBottom: spacing.sm }]}>Messages</Text> : null}
        ListEmptyComponent={
          (
            <EmptyState
              icon="chatbubbles-outline"
              title="No conversations yet"
              message="ستظهر هنا المحادثات فقط عندما ترسل رسالة أو تصلك رسالة من شخص آخر."
            />
          ) : null
        }
        renderItem={({ item }) => {
          const isTyping = false;
          const preview = isTyping ? 'typing…' : `${item.lastMessage?.sender === 'me' ? 'You: ' : ''}${item.lastMessage?.text ?? ''}`;
          return (
            <Pressable style={styles.chatRow} onPress={() => openConversation(item.user)}>
              <UserAvatar name={item.user.displayName} color={item.user.avatarColor} size={52} imageUrl={item.user.avatarUrl ?? undefined} />
              <View style={{ flex: 1 }}>
                <View style={styles.chatRowTop}>
                  <Text style={styles.chatName} numberOfLines={1}>{item.user.displayName}</Text>
                  <Text style={styles.chatTime}>{item.lastMessage ? formatRelativeTime(item.lastMessage.createdAt) : ''}</Text>
                </View>
                <View style={styles.chatRowBottom}>
                  <Text numberOfLines={1} style={[styles.chatPreview, isTyping && styles.typingPreview]}>{preview}</Text>
                  {item.convo.unread > 0 && (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadText}>{item.convo.unread}</Text>
                    </View>
                  )}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  title: { color: colors.text, fontSize: fontSizes.xxl, fontWeight: '800' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 42,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: fontSizes.sm },
  listContent: { paddingBottom: spacing.xxl },
  section: { marginBottom: spacing.xl, paddingHorizontal: spacing.lg },
  sectionTitle: { color: colors.textDim, fontSize: fontSizes.sm, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.md },
  followerCard: { alignItems: 'center', width: 78 },
  followerName: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '700', marginTop: spacing.xs },
  followBackBadge: { backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4 },
  followBackText: { color: '#04120C', fontSize: 9, fontWeight: '800' },
  startCard: { alignItems: 'center', width: 66 },
  startName: { color: colors.text, fontSize: fontSizes.xs, fontWeight: '700', marginTop: spacing.xs },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 2 },
  chatRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chatName: { color: colors.text, fontSize: fontSizes.md, fontWeight: '700', flex: 1, marginRight: spacing.sm },
  chatTime: { color: colors.textFaint, fontSize: 11 },
  chatRowBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  chatPreview: { color: colors.textDim, fontSize: fontSizes.sm, flex: 1, marginRight: spacing.sm },
  typingPreview: { color: colors.accent, fontStyle: 'italic' },
  unreadBadge: { backgroundColor: colors.accent, borderRadius: radius.pill, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  unreadText: { color: '#04120C', fontSize: 11, fontWeight: '800' },
});

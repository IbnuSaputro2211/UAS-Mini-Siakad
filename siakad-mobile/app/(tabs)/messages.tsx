import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  TextInput,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
  ScrollView,
  RefreshControl,
} from 'react-native';
import api from '../lib/api';
import { getUser } from '../lib/auth';
import {
  Ionicons,
  MaterialIcons,
  Feather,
  FontAwesome,
} from '@expo/vector-icons';

type User = {
  id: number;
  name: string;
  nim?: string;
  role?: string;
  avatar?: string;
};

type Message = {
  id: number;
  body: string;
  sender_id: number;
  recipient_id: number;
  created_at: string;
  read_at?: string;
  is_read?: boolean;
  title?: string;
  sender?: User;
  recipient?: User;
};

type Conversation = {
  user: User;
  lastMessage: Message;
  unreadCount: number;
};

export default function MessagesScreen() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [me, setMe] = useState<User | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<'conversations' | 'chat'>('conversations');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    fetchMessages();
    fetchUsersAndConversations();
  }, []);

  const fetchMessages = async (recipientId?: number) => {
    try {
      const endpoint = recipientId ? `/messages/conversation/${recipientId}` : '/messages';
      const resp = await api.get(endpoint);
      setMessages(resp.data);
    } catch (e) {
      console.warn(e);
      Alert.alert('Error', 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  };

  const fetchUsersAndConversations = async () => {
    setUsersLoading(true);
    try {
      const [usersResp, messagesResp] = await Promise.all([
        api.get('/users'),
        api.get('/messages'),
      ]);
      
      const currentUser = await getUser();
      const usersData = usersResp.data;
      const messagesData = messagesResp.data;
      
      setUsers(usersData);
      setMe(currentUser);
      
      // Build conversations
      const userMap = new Map<number, User>();
      usersData.forEach((user: User) => userMap.set(user.id, user));
      
      const conversationMap = new Map<number, Conversation>();
      
      messagesData.forEach((msg: Message) => {
        const otherUserId = msg.sender_id === currentUser.id ? msg.recipient_id : msg.sender_id;
        const otherUser = userMap.get(otherUserId);
        
        if (!otherUser) return;
        
        if (!conversationMap.has(otherUserId) || 
            new Date(msg.created_at) > new Date(conversationMap.get(otherUserId)!.lastMessage.created_at)) {
          conversationMap.set(otherUserId, {
            user: otherUser,
            lastMessage: msg,
            unreadCount: msg.recipient_id === currentUser.id && !msg.is_read ? 1 : 0,
          });
        } else if (msg.recipient_id === currentUser.id && !msg.is_read) {
          const conv = conversationMap.get(otherUserId)!;
          conv.unreadCount += 1;
        }
      });
      
      setConversations(Array.from(conversationMap.values()));
    } catch (e) {
      console.warn('Failed to load users', e);
      Alert.alert('Error', 'Failed to load users');
    } finally {
      setUsersLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchUsersAndConversations();
    setRefreshing(false);
  };

  const sendMessage = async () => {
    if (!body.trim() || !selectedUser) {
      Alert.alert('Validation', 'Please enter a message');
      return;
    }

    try {
      const payload = { 
        recipient_id: selectedUser.id, 
        body: body.trim() 
      };
      const resp = await api.post('/messages', payload);
      
      const newMessage = {
        ...resp.data,
        sender: me,
        recipient: selectedUser,
      };
      
      setMessages(prev => [newMessage, ...prev]);
      setBody('');
      
      // Update conversations
      updateConversationWithNewMessage(newMessage);
      
      // Scroll to bottom
      setTimeout(() => {
        flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
      }, 100);
      
    } catch (e) {
      console.warn(e);
      Alert.alert('Error', 'Failed to send message');
    }
  };

  const updateConversationWithNewMessage = (message: Message) => {
    setConversations(prev => {
      const existingConvIndex = prev.findIndex(c => c.user.id === message.recipient_id);
      
      if (existingConvIndex >= 0) {
        const updated = [...prev];
        updated[existingConvIndex] = {
          ...updated[existingConvIndex],
          lastMessage: message,
        };
        return updated.sort((a, b) => 
          new Date(b.lastMessage.created_at).getTime() - 
          new Date(a.lastMessage.created_at).getTime()
        );
      } else {
        const newConv: Conversation = {
          user: users.find(u => u.id === message.recipient_id)!,
          lastMessage: message,
          unreadCount: 0,
        };
        return [newConv, ...prev].sort((a, b) => 
          new Date(b.lastMessage.created_at).getTime() - 
          new Date(a.lastMessage.created_at).getTime()
        );
      }
    });
  };

  const startChat = async (user: User) => {
    setSelectedUser(user);
    setViewMode('chat');

    // Load messages in the chat
    await fetchMessages(user.id);

    // Mark conversation as read on the server, then update UI to clear badges
    try {
      await api.post('/messages/mark-read-conversation', { other_user_id: user.id });

      // Update local message list: set is_read = true for messages from this user to current user
      setMessages(prev => prev.map(m => (m.sender_id === user.id ? { ...m, is_read: true } : m)));

      // Update conversations to clear unread badge for this conversation
      setConversations(prev => prev.map(c => c.user.id === user.id ? { ...c, unreadCount: 0 } : c));
    } catch (e) {
      console.warn('Failed to mark conversation read', e);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return 'Now';
    if (diffMins < 60) return `${diffMins}m`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const filteredConversations = conversations.filter(conv =>
    conv.user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    conv.user.nim?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    conv.lastMessage.body.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredUsers = users.filter(
    user => user.id !== me?.id &&
    (user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
     user.nim?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const renderMessageItem = ({ item }: { item: Message }) => {
    const isMyMessage = item.sender_id === me?.id;
    
    return (
      <View style={[
        styles.messageContainer,
        isMyMessage ? styles.myMessageContainer : styles.theirMessageContainer
      ]}>
        <View style={[
          styles.messageBubble,
          isMyMessage ? styles.myMessageBubble : styles.theirMessageBubble
        ]}>
          {!isMyMessage && item.sender && (
            <Text style={styles.senderName}>
              {item.sender.name}
            </Text>
          )}
          <Text style={[
            styles.messageText,
            isMyMessage ? styles.myMessageText : styles.theirMessageText
          ]}>
            {item.body}
          </Text>
          <Text style={[
            styles.messageTime,
            isMyMessage ? styles.myMessageTime : styles.theirMessageTime
          ]}>
            {formatTime(item.created_at)}
          </Text>
        </View>
      </View>
    );
  };

  if (loading && viewMode === 'conversations') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4F46E5" />
          <Text style={styles.loadingText}>Loading messages...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {viewMode === 'conversations' ? (
        <>
          <View style={styles.header}>
            <View>
              <Text style={styles.headerTitle}>Messages</Text>
              <Text style={styles.subtitle}>
                {conversations.length} conversations
              </Text>
            </View>
            <TouchableOpacity style={styles.newChatButton}>
              <Ionicons name="create-outline" size={24} color="#4F46E5" />
            </TouchableOpacity>
          </View>

          <View style={styles.searchContainer}>
            <View style={styles.searchInputContainer}>
              <Feather name="search" size={20} color="#9CA3AF" style={styles.searchIcon} />
              <TextInput
                placeholder="Search conversations..."
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={styles.searchInput}
                placeholderTextColor="#9CA3AF"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Feather name="x" size={20} color="#9CA3AF" />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {usersLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#4F46E5" />
            </View>
          ) : (
            <FlatList
              data={filteredConversations}
              keyExtractor={(item) => `conv-${item.user.id}`}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
              }
              contentContainerStyle={styles.conversationsList}
              showsVerticalScrollIndicator={false}
              ListHeaderComponent={
                <View style={styles.newChatSection}>
                  <Text style={styles.sectionTitle}>New Chat</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {filteredUsers.slice(0, 10).map(user => (
                      <TouchableOpacity
                        key={user.id}
                        style={styles.quickContact}
                        onPress={() => startChat(user)}
                      >
                        <View style={styles.quickContactAvatar}>
                          <Text style={styles.quickContactInitials}>
                            {getInitials(user.name)}
                          </Text>
                        </View>
                        <Text style={styles.quickContactName} numberOfLines={1}>
                          {user.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              }
              ListEmptyComponent={
                <View style={styles.emptyContainer}>
                  <MaterialIcons name="chat-bubble-outline" size={64} color="#D1D5DB" />
                  <Text style={styles.emptyTitle}>No conversations yet</Text>
                  <Text style={styles.emptyText}>
                    Start a conversation by selecting a contact
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.conversationItem}
                  onPress={() => startChat(item.user)}
                  activeOpacity={0.7}
                >
                  <View style={styles.avatarContainer}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>
                        {getInitials(item.user.name)}
                      </Text>
                    </View>
                    {item.unreadCount > 0 && (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadCount}>
                          {item.unreadCount > 9 ? '9+' : item.unreadCount}
                        </Text>
                      </View>
                    )}
                  </View>
                  
                  <View style={styles.conversationContent}>
                    <View style={styles.conversationHeader}>
                      <Text style={styles.conversationName} numberOfLines={1}>
                        {item.user.name}
                      </Text>
                      <Text style={styles.conversationTime}>
                        {formatTime(item.lastMessage.created_at)}
                      </Text>
                    </View>
                    
                    <Text style={styles.lastMessage} numberOfLines={1}>
                      {item.lastMessage.sender_id === me?.id ? 'You: ' : ''}
                      {item.lastMessage.body}
                    </Text>
                    
                    {item.user.nim && (
                      <Text style={styles.userDetail}>
                        {item.user.nim} • {item.user.role || 'Student'}
                      </Text>
                    )}
                  </View>
                  
                  <MaterialIcons name="chevron-right" size={24} color="#D1D5DB" />
                </TouchableOpacity>
              )}
            />
          )}
        </>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.chatContainer}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
          <View style={styles.chatHeader}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => {
                setViewMode('conversations');
                setSelectedUser(null);
              }}
            >
              <Ionicons name="arrow-back" size={24} color="#374151" />
            </TouchableOpacity>
            
            <View style={styles.chatHeaderInfo}>
              <View style={styles.chatAvatar}>
                <Text style={styles.chatAvatarText}>
                  {selectedUser ? getInitials(selectedUser.name) : ''}
                </Text>
              </View>
              <View style={styles.chatUserInfo}>
                <Text style={styles.chatUserName}>{selectedUser?.name}</Text>
                {selectedUser?.nim && (
                  <Text style={styles.chatUserDetail}>
                    {selectedUser.nim} • {selectedUser.role || 'Student'}
                  </Text>
                )}
              </View>
            </View>
            
            <TouchableOpacity style={styles.headerActionButton}>
              <Feather name="phone" size={20} color="#4F46E5" />
            </TouchableOpacity>
          </View>

          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.messagesList}
            inverted
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyChatContainer}>
                <MaterialIcons name="chat" size={64} color="#E5E7EB" />
                <Text style={styles.emptyChatTitle}>No messages yet</Text>
                <Text style={styles.emptyChatText}>
                  Start the conversation with {selectedUser?.name}
                </Text>
              </View>
            }
            renderItem={renderMessageItem}
          />

          <View style={styles.inputContainer}>
            <TouchableOpacity style={styles.inputActionButton}>
              <Feather name="plus" size={24} color="#6B7280" />
            </TouchableOpacity>
            
            <TextInput
              placeholder="Type a message..."
              value={body}
              onChangeText={setBody}
              style={styles.messageInput}
              placeholderTextColor="#9CA3AF"
              multiline
              maxLength={500}
            />
            
            <TouchableOpacity 
              style={[styles.sendButton, !body.trim() && styles.sendButtonDisabled]}
              onPress={sendMessage}
              disabled={!body.trim()}
            >
              <Ionicons 
                name="send" 
                size={24} 
                color={body.trim() ? "#FFFFFF" : "#9CA3AF"} 
              />
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6B7280',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
  },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  newChatButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchContainer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: 16,
    color: '#111827',
  },
  conversationsList: {
    paddingBottom: 20,
  },
  newChatSection: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    backgroundColor: '#FFFFFF',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  quickContact: {
    alignItems: 'center',
    marginRight: 16,
    width: 60,
  },
  quickContactAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  quickContactInitials: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  quickContactName: {
    fontSize: 12,
    color: '#374151',
    textAlign: 'center',
  },
  conversationItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  unreadBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  unreadCount: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  conversationContent: {
    flex: 1,
    marginRight: 12,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  conversationName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    flex: 1,
  },
  conversationTime: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  lastMessage: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 4,
  },
  userDetail: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  chatContainer: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backButton: {
    padding: 8,
    marginRight: 12,
  },
  chatHeaderInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chatAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  chatAvatarText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  chatUserInfo: {
    flex: 1,
  },
  chatUserName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  chatUserDetail: {
    fontSize: 12,
    color: '#6B7280',
  },
  headerActionButton: {
    padding: 8,
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  messageContainer: {
    marginVertical: 6,
    marginHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  myMessageContainer: {
    alignSelf: 'flex-end',
    marginLeft: 60,
    marginRight: 8,
  },
  theirMessageContainer: {
    alignSelf: 'flex-start',
    marginLeft: 8,
    marginRight: 60,
  },
  messageBubble: {
    maxWidth: '75%',
    minWidth: 60,
    padding: 12,
    borderRadius: 18,
    flexShrink: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  myMessageBubble: {
    backgroundColor: '#4F46E5',
    borderBottomRightRadius: 8,
  },
  theirMessageBubble: {
    backgroundColor: '#FFFFFF',
    borderBottomLeftRadius: 8,
  },
  senderName: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 4,
    fontWeight: '500',
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  theirMessageText: {
    color: '#111827',
  },
  messageTime: {
    fontSize: 11,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  myMessageTime: {
    color: '#E0E7FF',
  },
  theirMessageTime: {
    color: '#9CA3AF',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  inputActionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  messageInput: {
    flex: 1,
    maxHeight: 100,
    backgroundColor: '#F3F4F6',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 16,
    color: '#111827',
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#F3F4F6',
  },
  emptyChatContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyChatTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyChatText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
});
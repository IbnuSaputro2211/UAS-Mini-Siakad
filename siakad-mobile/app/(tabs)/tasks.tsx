import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  TextInput,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Modal,
  ScrollView,
  RefreshControl,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from 'react-native';
import api, { resolveAndSetApiUrl } from '../lib/api';
import { getUser } from '../lib/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { 
  MaterialIcons, 
  Ionicons, 
  Feather, 
  FontAwesome 
} from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';

type Task = {
  id: number | string;
  title: string;
  description: string;
  // server uses 'is_done' boolean column; map it to is_done here
  is_done?: boolean;
  // owner id to determine edit permissions on client
  user_id?: number | null;
  created_at?: string;
  due_at?: string | null;
  priority?: 'low' | 'medium' | 'high';
};

export default function TasksScreen() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [modalVisible, setModalVisible] = useState(false);
  const [submissionLoading, setSubmissionLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [submissionsModalVisible, setSubmissionsModalVisible] = useState(false);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionsList, setSubmissionsList] = useState<any[] | null>(null);
  const [submissionsTask, setSubmissionsTask] = useState<Task | null>(null);

  useEffect(() => {
    fetchTasks();

    // load cached current user to determine ownership on client
    (async () => {
      try {
        const u = await getUser();
        setCurrentUser(u || null);
      } catch (e) {
        // ignore; leave null if unavailable
      }
    })();
  }, []);

  const TASKS_CACHE_KEY = 'tasks_cache';

  const fetchTasks = async () => {
    try {
      const resp = await api.get('/tasks');
      // normalize server fields (is_done -> is_done) to local Task shape
      const normalized = (resp.data || []).map((t: any) => ({
        ...t,
        is_done: !!t.is_done,
      }));

      setTasks(normalized);

      // cache tasks so we can show them when offline or when backend times out
      try {
        await AsyncStorage.setItem(TASKS_CACHE_KEY, JSON.stringify(normalized));
      } catch (e) {
        console.warn('Failed to write tasks cache', e);
      }

      return normalized;
    } catch (err: any) {
      console.warn('fetchTasks error', err?.message || err);

      // Attempt to re-resolve base URL (network changes / dev host changes)
      try {
        const resolved = await resolveAndSetApiUrl();
        console.log('fetchTasks: resolveAndSetApiUrl result', resolved);
      } catch (e) {
        console.warn('resolveAndSetApiUrl failed during fetch', e);
      }

      // if network/backend error, try to load cached tasks
      try {
        const raw = await AsyncStorage.getItem(TASKS_CACHE_KEY);
        if (raw) {
          const cached = JSON.parse(raw);
          setTasks(cached);
          Alert.alert('Offline', 'Could not reach server — showing cached tasks.');
          return cached;
        }
      } catch (e) {
        console.warn('Failed to load tasks cache', e);
      }

      Alert.alert('Error', 'Failed to load tasks. Please check your connection.');
      return [];
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchTasks();
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      Alert.alert('Validation Error', 'Title is required');
      return;
    }

    try {
      const taskData = { 
        title, 
        description, 
        priority,
        is_done: false,
        due_at: null
      };
      const resp = await api.post('/tasks', taskData);
      // server returns is_done; normalize before adding
      const created = { ...resp.data, is_done: !!resp.data.is_done };
      const newList = [created, ...tasks];
      setTasks(newList);
      try { await AsyncStorage.setItem(TASKS_CACHE_KEY, JSON.stringify(newList)); } catch (e) { console.warn('Failed to write tasks cache', e); }

      setTitle('');
      setDescription('');
      setPriority('medium');
      setModalVisible(false);
      Alert.alert('Success', 'Task created successfully!');
    } catch (e) {
      console.warn(e);
      Alert.alert('Error', 'Failed to create task. Please try again.');
    }
  };

  const handleUpdate = async () => {
    if (!editingTask || !title.trim()) return;

    try {
      const updatedTask = { ...editingTask, title, description, priority };
      const resp = await api.put(`/tasks/${editingTask.id}`, updatedTask);
      const normalized = { ...resp.data, is_done: !!resp.data.is_done };
      const updated = tasks.map(task => task.id === editingTask.id ? normalized : task);
      setTasks(updated);
      try { await AsyncStorage.setItem(TASKS_CACHE_KEY, JSON.stringify(updated)); } catch (e) { console.warn('Failed to write tasks cache', e); }
      setTitle('');
      setDescription('');
      setPriority('medium');
      setModalVisible(false);
      setEditMode(false);
      setEditingTask(null);
      Alert.alert('Success', 'Task updated successfully!');
    } catch (e) {
      console.warn(e);
      Alert.alert('Error', 'Failed to update task. Please try again.');
    }
  };

  const handleDelete = (taskId: number | string) => {
    // Client-side guard: only dosen may delete tasks
    if (currentUser?.role !== 'dosen') {
      Alert.alert('Forbidden', 'Only dosen can delete tasks.');
      return;
    }

    Alert.alert(
      'Delete Task',
      'Are you sure you want to delete this task?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const resp = await api.delete(`/tasks/${taskId}`);
              const filtered = tasks.filter(task => task.id !== taskId);
              setTasks(filtered);
              try { await AsyncStorage.setItem(TASKS_CACHE_KEY, JSON.stringify(filtered)); } catch (e) { console.warn('Failed to write tasks cache', e); }
              Alert.alert('Success', 'Task deleted successfully!');
            } catch (e: any) {
              console.warn(e);
              if (e?.response?.status === 403) {
                Alert.alert('Forbidden', 'You do not have permission to delete this task.');
                return;
              }
              Alert.alert('Error', 'Failed to delete task.');
            }
          }
        }
      ]
    );
  };

  const handleToggleComplete = async (task: Task) => {
    try {
      // Only the recipient student is allowed to mark their task complete
      const payload = { is_done: !task.is_done };
      const resp = await api.put(`/tasks/${task.id}`, payload);
      const normalized = { ...resp.data, is_done: !!resp.data.is_done };
      const updated = tasks.map(t => t.id === task.id ? normalized : t);
      setTasks(updated);
      try { await AsyncStorage.setItem(TASKS_CACHE_KEY, JSON.stringify(updated)); } catch (e) { console.warn('Failed to write tasks cache', e); }

      // If marking done, and current user is recipient, create submission record (server also does this)
      if (payload.is_done) {
        try {
          await api.post(`/tasks/${task.id}/submit`);
        } catch (e) {
          // ignore submission failures; server will create submission on toggle as well
        }
      }
    } catch (err: any) {
      console.warn(err);
      if (err?.response?.status === 403) {
        Alert.alert('Forbidden', 'You do not have permission to modify this task.');
        return;
      }
      Alert.alert('Error', 'Failed to update task status.');
    }
  };

  const fetchSubmissionsForTask = async (task: Task) => {
    try {
      setSubmissionsLoading(true);
      setSubmissionsTask(task);
      const resp = await api.get(`/tasks/${task.id}/submissions`);
      const list = Array.isArray(resp.data) ? resp.data : (resp.data?.data || []);
      setSubmissionsList(list);
      setSubmissionsModalVisible(true);
    } catch (err) {
      console.error(err);
      Alert.alert('Error', 'Could not fetch submissions for this task');
    } finally {
      setSubmissionsLoading(false);
    }
  };

  const openEditModal = (task: Task) => {
    // Prevent non-owners from opening the edit UI to avoid 403 on save.
    if (currentUser && task.user_id && currentUser.id !== task.user_id) {
      Alert.alert('Permission denied', 'You can only edit tasks you created.');
      return;
    }

    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority || 'medium');
    setEditMode(true);
    setModalVisible(true);
  };

  const openCreateModal = () => {
    if (currentUser?.role !== 'dosen') {
      Alert.alert('Forbidden', 'Only dosen can create tasks');
      return;
    }

    setTitle('');
    setDescription('');
    setPriority('medium');
    setEditMode(false);
    setEditingTask(null);
    setModalVisible(true);
  };

  const closeModal = () => {
    setModalVisible(false);
    setEditMode(false);
    setEditingTask(null);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return '#EF4444';
      case 'medium': return '#F59E0B';
      case 'low': return '#10B981';
      default: return '#6B7280';
    }
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'high': return 'keyboard-arrow-up';
      case 'medium': return 'remove';
      case 'low': return 'keyboard-arrow-down';
      default: return 'circle';
    }
  };

  const filteredTasks = tasks.filter(task => {
    // Apply search filter
    const matchesSearch = (task.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (task.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    
    // Apply status filter (use is_done)
    if (filter === 'active') return matchesSearch && !task.is_done;
    if (filter === 'completed') return matchesSearch && task.is_done;
    return matchesSearch;
  });

  // helper: fetch submission for a task for current user
  const fetchSubmission = async (taskId: number | string) => {
    try {
      const resp = await api.get(`/tasks/${taskId}/submission`);
      return resp.data;
    } catch (e: any) {
      if (e?.response?.status === 204) return null;
      console.warn('fetchSubmission error', e);
      return null;
    }
  };

  // Clear local tasks cache and reset UI (dev-only helper)
  const clearLocalTasks = async () => {
    try {
      await AsyncStorage.removeItem(TASKS_CACHE_KEY);
      setTasks([]);
      Alert.alert('Done', 'Local tasks cache cleared');
    } catch (e) {
      console.warn('clearLocalTasks error', e);
      Alert.alert('Error', 'Failed to clear local tasks cache');
    }
  };

  const handleSubmit = async (task: Task) => {
    // Offer choice: quick submit (no file) or attach file
    Alert.alert('Submit Task', 'Choose submission method', [
      { text: 'Quick Submit', onPress: async () => {
        try {
          const resp = await api.post(`/tasks/${task.id}/submit`);
          const sub = resp.data;
          if (sub?.is_late) {
            Alert.alert('Submitted', 'Your submission was recorded (Late).');
          } else {
            Alert.alert('Submitted', 'Your submission was recorded on time.');
          }
        } catch (e: any) {
          console.warn('submit failed', e);
          if (e?.response?.status === 403) {
            Alert.alert('Forbidden', 'You are not allowed to submit this task.');
            return;
          }
          Alert.alert('Error', 'Submission failed');
        }
      } },
      { text: 'Attach File', onPress: () => pickFileAndSubmit(task) },
      { text: 'Cancel', style: 'cancel' }
    ]);
  };

  const pickFileAndSubmit = async (task: Task) => {
    if (Platform.OS === 'web') {
      Alert.alert('Not supported', 'File attach from web is not supported yet.');
      return;
    }

    try {
      const res = await DocumentPicker.getDocumentAsync({ type: '*/*' });
      if (res.type === 'cancel') return;

      setSubmissionLoading(true);

      const form = new FormData();
      // @ts-ignore - Expo DocumentPicker's result needs to be converted
      form.append('file', {
        uri: res.uri,
        name: res.name || 'submission',
        type: (res.mimeType as string) || 'application/octet-stream'
      } as any);

      const resp = await api.post(`/tasks/${task.id}/submit`, form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      const sub = resp.data;
      if (sub?.is_late) {
        Alert.alert('Submitted', 'Your submission with file was recorded (Late).');
      } else {
        Alert.alert('Submitted', 'Your submission with file was recorded on time.');
      }
    } catch (e: any) {
      console.warn('file submit failed', e);
      Alert.alert('Error', 'File submission failed');
    } finally {
      setSubmissionLoading(false);
    }
  };

  // Count completed and undone (explicitly) across all tasks (including those added by other users)
  const completedCount = tasks.filter(task => task.is_done).length;
  const undoneCount = tasks.filter(task => !task.is_done).length;
  const activeCount = undoneCount;

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4F46E5" />
          <Text style={styles.loadingText}>Loading tasks...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Tasks</Text>
          <Text style={styles.subtitle}>
            {tasks.length} total • {activeCount} active • {completedCount} completed
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {__DEV__ && (
            <TouchableOpacity style={styles.clearButton} onPress={clearLocalTasks}>
              <Ionicons name="trash" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          )}

          {currentUser?.role === 'dosen' ? (
            <TouchableOpacity style={styles.addButton} onPress={openCreateModal}>
              <Ionicons name="add" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          ) : (
            <View style={[styles.addButton, { backgroundColor: '#E5E7EB', opacity: 0.6, justifyContent: 'center', alignItems: 'center' }]}>
              <Ionicons name="add" size={24} color="#9CA3AF" />
            </View>
          )}
        </View>
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
          <Feather name="search" size={20} color="#9CA3AF" style={styles.searchIcon} />
          <TextInput
            placeholder="Search tasks..."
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

      <View style={styles.filterContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <TouchableOpacity 
            style={[styles.filterButton, filter === 'all' && styles.filterButtonActive]} 
            onPress={() => setFilter('all')}
          >
            <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
              All ({tasks.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.filterButton, filter === 'active' && styles.filterButtonActive]} 
            onPress={() => setFilter('active')}
          >
            <Text style={[styles.filterText, filter === 'active' && styles.filterTextActive]}>
              Active ({activeCount})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.filterButton, filter === 'completed' && styles.filterButtonActive]} 
            onPress={() => setFilter('completed')}
          >
            <Text style={[styles.filterText, filter === 'completed' && styles.filterTextActive]}>
              Completed ({completedCount})
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      <FlatList
        data={filteredTasks}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialIcons name="assignment" size={64} color="#D1D5DB" />
            <Text style={styles.emptyTitle}>No tasks found</Text>
            <Text style={styles.emptyText}>
              {searchQuery ? 'Try a different search term' : 'Create your first task to get started'}
            </Text>
            {!searchQuery && (
              <TouchableOpacity style={styles.emptyButton} onPress={openCreateModal}>
                <Text style={styles.emptyButtonText}>Create Task</Text>
              </TouchableOpacity>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity 
            style={[styles.taskCard, item.is_done && styles.taskCardCompleted]}
            onPress={() => openEditModal(item)}
            activeOpacity={0.7}
          >
            <TouchableOpacity 
              style={[styles.checkbox, item.is_done && styles.checkboxCompleted, currentUser?.role === 'dosen' && styles.checkboxDisabled]}
              onPress={() => {
                // Dosen cannot mark tasks completed; allow any mahasiswa to toggle completion
                if (currentUser?.role === 'dosen') {
                  Alert.alert('Action not allowed', 'Dosen cannot mark tasks as completed. Use the submissions view to see who submitted.');
                  return;
                }

                if (currentUser?.role === 'mahasiswa') {
                  // Allow any mahasiswa to mark completed (server validates allowed fields)
                  handleToggleComplete(item);
                  return;
                }

                // Fallback: forbid for other roles
                Alert.alert('Forbidden', 'Only mahasiswa can mark tasks as complete.');
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              {item.is_done && (
                <MaterialIcons name="check" size={18} color="#FFFFFF" />
              )}
            </TouchableOpacity>
            
            <View style={styles.taskContent}>
              <View style={styles.taskHeader}>
                <Text 
                  style={[styles.taskTitle, item.is_done && styles.taskTitleCompleted]}
                  numberOfLines={1}
                >
                  {item.title}
                </Text>
                <View style={styles.priorityBadge}>
                  <MaterialIcons 
                    name={getPriorityIcon(item.priority || 'medium')} 
                    size={14} 
                    color={getPriorityColor(item.priority || 'medium')} 
                  />
                  <Text style={[styles.priorityText, { color: getPriorityColor(item.priority || 'medium') }]}>
                    {item.priority || 'medium'}
                  </Text>
                </View>
              </View>
              
              {item.description ? (
                <Text 
                  style={[styles.taskDescription, item.is_done && styles.taskDescriptionCompleted]}
                  numberOfLines={2}
                >
                  {item.description}
                </Text>
              ) : null}
              
              {item.due_at ? (
                <Text style={styles.taskDate}>
                  Due {new Date(item.due_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </Text>
              ) : item.created_at ? (
                <Text style={styles.taskDate}>
                  {new Date(item.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </Text>
              ) : null}
            </View>
            
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <TouchableOpacity 
                  style={[styles.deleteButton, currentUser?.role !== 'dosen' && styles.deleteButtonDisabled]}
                  onPress={() => handleDelete(item.id)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  disabled={currentUser?.role !== 'dosen'}
                  accessibilityState={{ disabled: currentUser?.role !== 'dosen' }}
                >
                  <Feather name="trash-2" size={18} color={currentUser?.role !== 'dosen' ? '#D1D5DB' : '#9CA3AF'} />
                </TouchableOpacity>

              {/* If viewer is dosen, show Submissions button to view which mahasiswa submitted */}
              {currentUser?.role === 'dosen' && (
                <TouchableOpacity
                  style={styles.submissionsButton}
                  onPress={async () => {
                    await fetchSubmissionsForTask(item);
                  }}
                >
                  <FontAwesome name="users" size={16} color="#4F46E5" />
                  <Text style={styles.submissionsButtonText}>Submissions</Text>
                </TouchableOpacity>
              )}

              {/* If the current user is the recipient student, show Submit button */}
              {currentUser?.role === 'mahasiswa' && currentUser?.id === item.user_id && (
                <TouchableOpacity
                  style={styles.submitButton}
                  onPress={() => handleSubmit(item)}
                  disabled={submissionLoading}
                >
                  {submissionLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitButtonText}>Submit</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </TouchableOpacity>
        )}
      />

      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalContainer}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editMode ? 'Edit Task' : 'Create New Task'}
              </Text>
              <TouchableOpacity onPress={closeModal}>
                <Feather name="x" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.inputLabel}>Title *</Text>
              <TextInput
                placeholder="Enter task title"
                value={title}
                onChangeText={setTitle}
                style={styles.modalInput}
                placeholderTextColor="#9CA3AF"
              />

              <Text style={styles.inputLabel}>Description</Text>
              <TextInput
                placeholder="Enter task description"
                value={description}
                onChangeText={setDescription}
                style={[styles.modalInput, styles.textArea]}
                placeholderTextColor="#9CA3AF"
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              <Text style={styles.inputLabel}>Priority</Text>
              <View style={styles.priorityContainer}>
                {(['low', 'medium', 'high'] as const).map((level) => (
                  <TouchableOpacity
                    key={level}
                    style={[
                      styles.priorityOption,
                      priority === level && styles.priorityOptionSelected,
                      { borderColor: getPriorityColor(level) }
                    ]}
                    onPress={() => setPriority(level)}
                  >
                    <MaterialIcons 
                      name={getPriorityIcon(level)} 
                      size={16} 
                      color={priority === level ? '#FFFFFF' : getPriorityColor(level)} 
                    />
                    <Text style={[
                      styles.priorityOptionText,
                      priority === level && styles.priorityOptionTextSelected
                    ]}>
                      {level.charAt(0).toUpperCase() + level.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity 
                style={styles.cancelButton}
                onPress={closeModal}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.submitButton, !title.trim() && styles.submitButtonDisabled]}
                onPress={editMode ? handleUpdate : handleCreate}
                disabled={!title.trim()}
              >
                <Text style={styles.submitButtonText}>
                  {editMode ? 'Update Task' : 'Create Task'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="slide"
        transparent={true}
        visible={submissionsModalVisible}
        onRequestClose={() => setSubmissionsModalVisible(false)}
      >
        <View style={styles.submissionsModalOverlay}>
          <View style={styles.submissionsModalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Submissions</Text>
              <TouchableOpacity onPress={() => setSubmissionsModalVisible(false)}>
                <Feather name="x" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <View style={{ padding: 12, flex: 1 }}>
              {submissionsLoading ? (
                <ActivityIndicator size="large" color="#4F46E5" />
              ) : submissionsList && submissionsList.length > 0 ? (
                <FlatList
                  data={submissionsList}
                  keyExtractor={(s) => String(s.user_id)}
                  renderItem={({ item }) => (
                    <View style={styles.submissionRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.submissionName}>{item.user_name || 'Unknown'}</Text>
                        <Text style={styles.submissionMeta}>{item.submitted_at ? new Date(item.submitted_at).toLocaleString() : 'Not submitted'}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        {item.is_late && <Text style={styles.lateBadge}>Late</Text>}
                        {item.file_url ? (
                          <TouchableOpacity onPress={() => Linking.openURL(item.file_url)} style={styles.openFileButton}>
                            <Text style={styles.openFileText}>Open</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  )}
                />
              ) : (
                <View style={{ alignItems: 'center', marginTop: 24 }}>
                  <Text style={{ color: '#6B7280' }}>No submissions yet.</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>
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
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#4F46E5',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  clearButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EF4444',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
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
  filterContainer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    marginRight: 8,
  },
  filterButtonActive: {
    backgroundColor: '#4F46E5',
  },
  filterText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  listContainer: {
    padding: 16,
    paddingBottom: 100,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  taskCardCompleted: {
    opacity: 0.7,
    backgroundColor: '#F9FAFB',
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#D1D5DB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkboxCompleted: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  checkboxDisabled: {
    opacity: 0.6,
    borderColor: '#E5E7EB',
    backgroundColor: '#F3F4F6',
  },
  taskContent: {
    flex: 1,
    marginRight: 12,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    flex: 1,
    marginRight: 8,
  },
  taskTitleCompleted: {
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  priorityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  priorityText: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
    textTransform: 'capitalize',
  },
  taskDescription: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
    marginBottom: 8,
  },
  taskDescriptionCompleted: {
    color: '#9CA3AF',
  },
  taskDate: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  deleteButton: {
    padding: 4,
  },
  deleteButtonDisabled: {
    opacity: 0.5,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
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
    marginBottom: 24,
  },
  emptyButton: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
  },
  modalBody: {
    padding: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 8,
  },
  modalInput: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111827',
    marginBottom: 20,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  priorityContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  priorityOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    marginHorizontal: 4,
  },
  priorityOptionSelected: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  priorityOptionText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  priorityOptionTextSelected: {
    color: '#FFFFFF',
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    marginRight: 8,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
  submitButton: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#4F46E5',
    alignItems: 'center',
    marginLeft: 8,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  submissionsButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EDE9FE',
    marginLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  submissionsButtonText: {
    color: '#4F46E5',
    marginLeft: 8,
    fontWeight: '600',
  },
  submissionsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  submissionsModalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    maxHeight: '80%',
    overflow: 'hidden',
  },
  submissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  submissionName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  submissionMeta: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  lateBadge: {
    backgroundColor: '#FEF3F2',
    color: '#B91C1C',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: '700',
  },
  openFileButton: {
    marginTop: 8,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
  },
  openFileText: {
    color: '#4F46E5',
    fontWeight: '600',
  },
});
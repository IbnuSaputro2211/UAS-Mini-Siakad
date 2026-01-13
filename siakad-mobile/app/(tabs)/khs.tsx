import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  FlatList,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Dimensions,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { db } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, doc, updateDoc, getDoc, deleteDoc } from 'firebase/firestore';
import { getUser } from '../lib/auth';
import { MaterialIcons, Ionicons, Feather } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

export default function KhsScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [semesters, setSemesters] = useState<any[]>([]);
  const [firebaseAvailable, setFirebaseAvailable] = useState<boolean | null>(null);
  const [expandedSemesters, setExpandedSemesters] = useState<Set<string>>(new Set());
  const [currentUser, setCurrentUser] = useState<any | null>(null);

  // Modal and form state
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMode, setModalMode] = useState<'addSemester' | 'addCourse' | 'editCourse' | null>(null);
  const [semesterNumber, setSemesterNumber] = useState<string>('');
  const [currentSemesterId, setCurrentSemesterId] = useState<string | null>(null);

  // Course form
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseCredits, setCourseCredits] = useState<string>('3');
  const [courseGrade, setCourseGrade] = useState('A');
  const [editingCourseIndex, setEditingCourseIndex] = useState<number | null>(null);

  const toggleSemester = (semesterId: string) => {
    const newExpanded = new Set(expandedSemesters);
    if (newExpanded.has(semesterId)) {
      newExpanded.delete(semesterId);
    } else {
      newExpanded.add(semesterId);
    }
    setExpandedSemesters(newExpanded);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    // Re-fetch data logic here if needed
    setTimeout(() => setRefreshing(false), 1000);
  };

  /* CRUD helpers for semesters and courses */
  const openAddSemesterModal = () => {
    if (currentUser?.role !== 'dosen') {
      Alert.alert('Akses ditolak', 'Hanya dosen yang dapat melakukan operasi ini');
      return;
    }
    setSemesterNumber('');
    setModalMode('addSemester');
    setModalVisible(true);
  };

  const handleCreateSemester = async () => {
    if (!semesterNumber.trim()) {
      Alert.alert('Validation', 'Nomor semester diperlukan');
      return;
    }

    try {
      const user = await getUser();
      if (!user) throw new Error('User not found');
      if (user.role !== 'dosen') { Alert.alert('Akses ditolak', 'Hanya dosen yang dapat melakukan operasi ini'); return; }

      const { getDb } = await import('../lib/firebase');
      const dbNow = getDb();
      if (!dbNow) throw new Error('Firestore not initialized');

      const semRef = collection(dbNow, 'khs', user.nim, 'semesters');
      await addDoc(semRef, { semester: Number(semesterNumber), courses: [], ip: 0 });

      setModalVisible(false);
      Alert.alert('Sukses', 'Semester berhasil ditambahkan');
    } catch (e) {
      console.warn('Create semester failed', e);
      Alert.alert('Error', 'Gagal menambahkan semester');
    }
  };

  const openAddCourseModal = (semesterId: string) => {
    setCurrentSemesterId(semesterId);
    setCourseCode('');
    setCourseName('');
    setCourseCredits('3');
    setCourseGrade('A');
    setEditingCourseIndex(null);
    setModalMode('addCourse');
    setModalVisible(true);
  };

  const recalcIPForCourses = (courses: any[]) => {
    // simple grade -> points map
    const gradePoints: any = {
      'A': 4.0, 'A-': 3.7, 'B+': 3.3, 'B': 3.0, 'B-': 2.7,
      'C+': 2.3, 'C': 2.0, 'D': 1.0, 'E': 0.0,
    };

    let totalCredits = 0;
    let totalPoints = 0;

    for (const c of courses) {
      const credits = Number(c.credits || 0);
      const gp = gradePoints[c.grade] ?? 0;
      totalCredits += credits;
      totalPoints += gp * credits;
    }

    if (totalCredits === 0) return 0;
    return Number((totalPoints / totalCredits).toFixed(2));
  };

  const handleCreateCourse = async () => {
    if (!currentSemesterId) return Alert.alert('Error', 'Semester tidak ditemukan');
    if (!courseCode.trim() || !courseName.trim()) return Alert.alert('Validation', 'Kode dan nama mata kuliah diperlukan');

    try {
      const user = await getUser();
      if (!user) throw new Error('User not found');
      if (user.role !== 'dosen') { Alert.alert('Akses ditolak', 'Hanya dosen yang dapat melakukan operasi ini'); return; }

      const { getDb } = await import('../lib/firebase');
      const dbNow = getDb();
      if (!dbNow) throw new Error('Firestore not initialized');

      const semDoc = doc(dbNow, 'khs', user.nim, 'semesters', currentSemesterId);
      const snap = await getDoc(semDoc);
      const sem = snap.exists() ? snap.data() : { courses: [] };
      const courses = Array.isArray(sem.courses) ? [...sem.courses] : [];

      courses.push({ code: courseCode.trim(), name: courseName.trim(), credits: Number(courseCredits || 0), grade: (courseGrade || 'A') });

      const ip = recalcIPForCourses(courses);

      await updateDoc(semDoc, { courses, ip });

      setModalVisible(false);
      setCurrentSemesterId(null);
      Alert.alert('Sukses', 'Mata kuliah berhasil ditambahkan');
    } catch (e) {
      console.warn('Create course failed', e);
      Alert.alert('Error', 'Gagal menambahkan mata kuliah');
    }
  };

  const openEditCourseModal = (semesterId: string, course: any, index: number) => {
    if (currentUser?.role !== 'dosen') {
      Alert.alert('Akses ditolak', 'Hanya dosen yang dapat melakukan operasi ini');
      return;
    }
    setCurrentSemesterId(semesterId);
    setCourseCode(course.code || '');
    setCourseName(course.name || '');
    setCourseCredits(String(course.credits || '3'));
    setCourseGrade(course.grade || 'A');
    setEditingCourseIndex(index);
    setModalMode('editCourse');
    setModalVisible(true);
  };

  const handleUpdateCourse = async () => {
    if (!currentSemesterId || editingCourseIndex === null) return;
    try {
      const user = await getUser();
      if (!user) throw new Error('User not found');
      if (user.role !== 'dosen') { Alert.alert('Akses ditolak', 'Hanya dosen yang dapat melakukan operasi ini'); return; }

      const { getDb } = await import('../lib/firebase');
      const dbNow = getDb();
      if (!dbNow) throw new Error('Firestore not initialized');

      const semDoc = doc(dbNow, 'khs', user.nim, 'semesters', currentSemesterId);
      const snap = await getDoc(semDoc);
      const sem = snap.exists() ? snap.data() : { courses: [] };
      const courses = Array.isArray(sem.courses) ? [...sem.courses] : [];

      courses[editingCourseIndex] = { code: courseCode.trim(), name: courseName.trim(), credits: Number(courseCredits || 0), grade: (courseGrade || 'A') };

      const ip = recalcIPForCourses(courses);

      await updateDoc(semDoc, { courses, ip });

      setModalVisible(false);
      setCurrentSemesterId(null);
      setEditingCourseIndex(null);
      Alert.alert('Sukses', 'Mata kuliah berhasil diperbarui');
    } catch (e) {
      console.warn('Update course failed', e);
      Alert.alert('Error', 'Gagal memperbarui mata kuliah');
    }
  };

  const handleDeleteCourse = (semesterId: string, index: number) => {
    Alert.alert('Hapus Mata Kuliah', 'Anda yakin ingin menghapus mata kuliah ini?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus', style: 'destructive', onPress: async () => {
          try {
            const user = await getUser();
            if (!user) throw new Error('User not found');
            if (user.role !== 'dosen') { Alert.alert('Akses ditolak', 'Hanya dosen yang dapat melakukan operasi ini'); return; }

            const { getDb } = await import('../lib/firebase');
            const dbNow = getDb();
            if (!dbNow) throw new Error('Firestore not initialized');

            const semDoc = doc(dbNow, 'khs', user.nim, 'semesters', semesterId);
            const snap = await getDoc(semDoc);
            const sem = snap.exists() ? snap.data() : { courses: [] };
            const courses = Array.isArray(sem.courses) ? [...sem.courses] : [];

            courses.splice(index, 1);

            const ip = recalcIPForCourses(courses);

            await updateDoc(semDoc, { courses, ip });
            Alert.alert('Sukses', 'Mata kuliah dihapus');
          } catch (e) {
            console.warn('Delete course failed', e);
            Alert.alert('Error', 'Gagal menghapus mata kuliah');
          }
        }
      }
    ]);
  };

  useEffect(() => {
    let unsub: any;
    (async () => {
      const user = await getUser();
      setCurrentUser(user || null);
      if (!user) return setLoading(false);

      try {
        const mod = await import('../lib/firebase');
        if (mod && typeof mod.ensureInitialized === 'function') {
          await mod.ensureInitialized();
        }
      } catch (e) {
        console.warn('KHS: runtime firebase ensureInitialized failed', e);
      }

      const { getDb } = await import('../lib/firebase');
      const dbNow = getDb();
      if (!dbNow) {
        console.warn('Firebase Firestore instance not initialized.');
        setFirebaseAvailable(false);
        setLoading(false);
        return;
      }
      setFirebaseAvailable(true);

      const q = collection(dbNow, 'khs', user.nim, 'semesters');
      unsub = onSnapshot(q, (snap) => {
        const data: any[] = [];
        snap.forEach((d) => data.push({ id: d.id, ...d.data() }));
        // Sort semesters descending
        data.sort((a, b) => b.semester - a.semester);

        // Normalize legacy field names: support both `courses` and `matakuliah` (from seed scripts)
        const normalized = data.map((s) => {
          const courses = Array.isArray(s.courses)
            ? s.courses
            : (Array.isArray(s.matakuliah)
              ? s.matakuliah.map((m: any) => ({
                  code: m.kode_mk || m.code || '',
                  name: m.nama_mk || m.name || '',
                  credits: Number(m.sks ?? m.credits ?? 0),
                  grade: m.nilai || m.grade || 'A',
                  bobot: m.bobot ?? null,
                }))
              : []);

          const ipVal = (s.ip !== undefined) ? s.ip : (courses.length ? recalcIPForCourses(courses) : 0);

          return { ...s, courses, ip: ipVal };
        });

        setSemesters(normalized);
        setLoading(false);
      }, (err) => { 
        console.warn('Firestore onSnapshot error', err); 
        setLoading(false); 
      });
    })();

    return () => { if (unsub) unsub(); };
  }, []);

  const getIPColor = (ip: number) => {
    if (ip >= 3.5) return '#10B981';
    if (ip >= 3.0) return '#3B82F6';
    if (ip >= 2.5) return '#F59E0B';
    return '#EF4444';
  };

  const getGradeColor = (grade: string) => {
    const gradeMap: { [key: string]: string } = {
      'A': '#10B981',
      'A-': '#34D399',
      'B+': '#60A5FA',
      'B': '#3B82F6',
      'B-': '#93C5FD',
      'C+': '#FBBF24',
      'C': '#F59E0B',
      'D': '#EF4444',
      'E': '#DC2626',
    };
    return gradeMap[grade] || '#6B7280';
  };

  const calculateOverallIPK = () => {
    if (semesters.length === 0) return 0;
    const totalIP = semesters.reduce((sum, semester) => sum + (semester.ip || 0), 0);
    return (totalIP / semesters.length).toFixed(2);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4F46E5" />
          <Text style={styles.loadingText}>Memuat data KHS...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (firebaseAvailable === false) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={64} color="#EF4444" />
          <Text style={styles.errorTitle}>Koneksi Bermasalah</Text>
          <Text style={styles.errorText}>
            Firebase tidak terkonfigurasi dengan benar. Periksa konfigurasi aplikasi.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (semesters.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView 
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          contentContainerStyle={styles.emptyContainer}
        >
          <Ionicons name="school-outline" size={80} color="#9CA3AF" />
          <Text style={styles.emptyTitle}>Data KHS Belum Tersedia</Text>
          <Text style={styles.emptyText}>
            Data Kartu Hasil Studi akan muncul setelah diinput oleh admin.
          </Text>
          <TouchableOpacity style={styles.refreshButton} onPress={onRefresh}>
            <Ionicons name="refresh" size={20} color="#FFFFFF" />
            <Text style={styles.refreshButtonText}>Refresh</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Kartu Hasil Studi</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={styles.ipkContainer}>
            <Text style={styles.ipkLabel}>IPK Kumulatif</Text>
            <Text style={styles.ipkValue}>{calculateOverallIPK()}</Text>
          </View>
          {currentUser?.role === 'dosen' && (
            <TouchableOpacity style={styles.addButton} onPress={openAddSemesterModal}>
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <FlatList
        data={semesters}
        keyExtractor={(i) => i.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const isExpanded = expandedSemesters.has(item.id);
          
          return (
            <View style={styles.semesterCard}>
              <TouchableOpacity 
                style={styles.semesterHeader}
                onPress={() => toggleSemester(item.id)}
                activeOpacity={0.7}
              >
                <View style={styles.semesterInfo}>
                  <View style={styles.semesterIcon}>
                    <Ionicons name="library" size={20} color="#4F46E5" />
                  </View>
                  <View>
                    <Text style={styles.semesterTitle}>Semester {item.semester}</Text>
                    <Text style={styles.courseCount}>
                      {item.courses?.length || 0} Mata Kuliah
                    </Text>
                  </View>
                </View>
                <View style={styles.headerRight}>
                  <View style={[styles.ipBadge, { backgroundColor: getIPColor(item.ip || 0) + '20' }]}>
                    <Text style={[styles.ipText, { color: getIPColor(item.ip || 0) }]}>
                      IP: {item.ip?.toFixed(2) || '-'}
                    </Text>
                  </View>
                  <MaterialIcons 
                    name={isExpanded ? 'expand-less' : 'expand-more'} 
                    size={24} 
                    color="#6B7280" 
                  />
                </View>
              </TouchableOpacity>

              {isExpanded && (
                <View style={styles.coursesContainer}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 }}>
                    <View style={styles.courseHeader}>
                      <Text style={styles.courseHeaderText}>Mata Kuliah</Text>
                      <Text style={styles.courseHeaderText}>Nilai</Text>
                    </View>
                    {currentUser?.role === 'dosen' && (
                      <TouchableOpacity style={styles.smallAddButton} onPress={() => openAddCourseModal(item.id)}>
                        <Ionicons name="add" size={18} color="#FFFFFF" />
                      </TouchableOpacity>
                    )}
                  </View>

                  {item.courses && item.courses.length > 0 ? item.courses.map((c: any, idx: number) => (
                    <View key={c.code + idx} style={styles.courseItem}>
                      <View style={styles.courseInfo}>
                        <Text style={styles.courseCode}>{c.code}</Text>
                        <Text style={styles.courseName}>{c.name}</Text>
                        <Text style={styles.courseCredits}>{c.credits || 0} SKS</Text>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[styles.gradeBadge, { backgroundColor: getGradeColor(c.grade) + '20' }]}>
                          <Text style={[styles.gradeText, { color: getGradeColor(c.grade) }]}>
                            {c.grade}
                          </Text>
                        </View>

                        {currentUser?.role === 'dosen' && (
                          <>
                            <TouchableOpacity onPress={() => openEditCourseModal(item.id, c, idx)} style={styles.iconButton}>
                              <Feather name="edit" size={18} color="#6B7280" />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleDeleteCourse(item.id, idx)} style={styles.iconButton}>
                              <Feather name="trash-2" size={18} color="#EF4444" />
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    </View>
                  )) : (
                    <View style={{ padding: 16 }}>
                      <Text style={{ color: '#6B7280' }}>Belum ada mata kuliah</Text>
                    </View>
                  )}
                </View>
              )} 
            </View>
          );
        }}
        ListFooterComponent={<View style={styles.footer} />}
      />

      {/* Modal for adding/editing */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <ScrollView>
              {modalMode === 'addSemester' && (
                <>
                  <Text style={styles.modalTitle}>Tambah Semester</Text>
                  <TextInput placeholder="Nomor Semester (angka)" value={semesterNumber} onChangeText={setSemesterNumber} keyboardType="numeric" style={styles.input} />
                  <TouchableOpacity style={styles.modalPrimaryButton} onPress={handleCreateSemester}>
                    <Text style={styles.modalPrimaryButtonText}>Tambah Semester</Text>
                  </TouchableOpacity>
                </>
              )}

              {(modalMode === 'addCourse' || modalMode === 'editCourse') && (
                <>
                  <Text style={styles.modalTitle}>{modalMode === 'addCourse' ? 'Tambah Mata Kuliah' : 'Edit Mata Kuliah'}</Text>

                  <TextInput placeholder="Kode Mata Kuliah" value={courseCode} onChangeText={setCourseCode} style={styles.input} />
                  <TextInput placeholder="Nama Mata Kuliah" value={courseName} onChangeText={setCourseName} style={styles.input} />
                  <TextInput placeholder="SKS" value={courseCredits} onChangeText={setCourseCredits} keyboardType="numeric" style={styles.input} />
                  <TextInput placeholder="Nilai (A, B+, C, dll)" value={courseGrade} onChangeText={setCourseGrade} style={styles.input} />

                  <TouchableOpacity style={styles.modalPrimaryButton} onPress={modalMode === 'addCourse' ? handleCreateCourse : handleUpdateCourse}>
                    <Text style={styles.modalPrimaryButtonText}>{modalMode === 'addCourse' ? 'Tambah Mata Kuliah' : 'Simpan Perubahan'}</Text>
                  </TouchableOpacity>
                </>
              )}

              <TouchableOpacity style={styles.modalSecondaryButton} onPress={() => setModalVisible(false)}>
                <Text style={styles.modalSecondaryButtonText}>Batal</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
    backgroundColor: '#F9FAFB',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#6B7280',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F9FAFB',
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
    marginTop: 16,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F9FAFB',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4F46E5',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  addButton: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  smallAddButton: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconButton: {
    padding: 8,
    borderRadius: 8,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
    maxHeight: '80%'
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    marginBottom: 12,
    color: '#111827'
  },
  modalPrimaryButton: {
    backgroundColor: '#4F46E5',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  modalPrimaryButtonText: { color: '#FFFFFF', fontWeight: '700' },
  modalSecondaryButton: { paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  modalSecondaryButtonText: { color: '#6B7280' },
  refreshButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  ipkContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#4F46E5',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  ipkLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    opacity: 0.9,
  },
  ipkValue: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  listContainer: {
    padding: 16,
  },
  semesterCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    overflow: 'hidden',
  },
  semesterHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  semesterInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  semesterIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  semesterTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  courseCount: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ipBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  ipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  coursesContainer: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
  },
  courseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
    marginBottom: 4,
  },
  courseHeaderText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
  },
  courseItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F9FAFB',
  },
  courseInfo: {
    flex: 1,
    marginRight: 12,
  },
  courseCode: {
    fontSize: 11,
    color: '#6B7280',
    fontWeight: '500',
    marginBottom: 2,
  },
  courseName: {
    fontSize: 14,
    color: '#111827',
    fontWeight: '500',
    marginBottom: 4,
  },
  courseCredits: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  gradeBadge: {
    minWidth: 44,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  gradeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  footer: {
    height: 20,
  },
});
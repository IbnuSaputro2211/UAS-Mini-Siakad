import React, { useEffect, useState } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  ActivityIndicator, 
  Image, 
  StyleSheet, 
  ScrollView, 
  Alert,
  SafeAreaView,
  Platform
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons, MaterialIcons, Feather, FontAwesome5 } from '@expo/vector-icons';
import api from '../lib/api';
import { getUser, setUser } from '../lib/auth';
import { useRouter } from 'expo-router';
import * as Animatable from 'react-native-animatable';

export default function ProfileScreen() {
  const [user, setLocalUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [alamat, setAlamat] = useState('');
  const [nim, setNim] = useState('');

  const router = useRouter();

  useEffect(() => {
    loadUserData();
  }, []);

  async function loadUserData() {
    const u = await getUser();
    setLocalUser(u);
    if (u) {
      setName(u.name || '');
      setEmail(u.email || '');
      setAlamat(u.alamat || '');
      setNim(u.nim || '');
    }
    setLoading(false);
  }



  async function pickImage() {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (!permissionResult.granted) {
        Alert.alert('Permission Required', 'You need to allow access to your photos.');
        return;
      }

      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: false,
      });

      if (res.canceled) return;

      const asset = res.assets[0];
      await uploadImage(asset.uri, asset.type || 'image/jpeg');
    } catch (error) {
      console.error('Image picker error:', error);
      Alert.alert('Error', 'Failed to pick image');
    }
  }

  async function uploadImage(localUri: string, mimeType: string) {
    setUploading(true);
    const form = new FormData();
    let filename = localUri.split('/').pop() || 'photo.jpg';
    if (!filename.includes('.')) filename = filename + (mimeType.includes('png') ? '.png' : '.jpg');

    try {
      // Web / blob handling: convert blob URL to a real File so FormData includes a file part
      if (Platform.OS === 'web' || localUri.startsWith('blob:')) {
        console.log('Detected web/blob URI, fetching blob to convert to File');
        const resp = await fetch(localUri);
        const blob = await resp.blob();
        const finalType = blob.type || mimeType || 'image/jpeg';
        // `File` is available in browser environments
        const file = new File([blob], filename, { type: finalType });
        form.append('foto', file as any);
        // debug entries (only works on web)
        try {
          for (const entry of (form as any).entries()) console.log('form entry', entry[0], entry[1]);
        } catch (e) { /* ignore */ }
      } else {
        // Native: append file descriptor object with uri
        form.append('foto', {
          uri: localUri,
          type: mimeType,
          name: filename,
        } as any);
      }

      console.log('Uploading image', { filename, mimeType, localUri, baseURL: api.defaults.baseURL });
      const resp = await api.post('/profile', form);
      const updated = resp.data;
      // Ensure absolute URL for immediate display (some backends return relative '/storage/..')
      if (updated?.foto_url && updated.foto_url.startsWith('/')) {
        const base = (api.defaults.baseURL ?? '').replace(/\/api$/, '');
        updated.foto_url = `${base}${updated.foto_url}`;
      }
      setLocalUser(updated);
      await setUser(updated);
      // navigate back to dashboard so the updated profile is visible immediately
      setTimeout(() => {
        try { router.replace('/(tabs)'); } catch (e) { /* ignore */ }
      }, 300);
      Alert.alert('Success', 'Profile photo updated successfully!');
    } catch (e: any) {
      console.error('Upload error:', e);
      const serverMsg = e?.response?.data?.message || (e?.response?.data?.errors?.foto && e.response.data.errors.foto[0]);
      const msg = serverMsg || e?.message || 'Failed to upload photo';
      Alert.alert('Error', msg);
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    if (!name.trim() || !email.trim()) {
      Alert.alert('Validation Error', 'Name and Email are required');
      return;
    }

    setSaving(true);
    try {
      const resp = await api.post('/profile', { 
        name, 
        email, 
        alamat,
        nim,
        kelas: user?.kelas,
      });
      const updated = resp.data;
      if (updated?.foto_url && updated.foto_url.startsWith('/')) {
        const base = (api.defaults.baseURL ?? '').replace(/\/api$/, '');
        updated.foto_url = `${base}${updated.foto_url}`;
      }
      setLocalUser(updated);
      await setUser(updated);
      // navigate back to dashboard so the updated profile is visible immediately
      setTimeout(() => {
        try { router.replace('/(tabs)'); } catch (e) { /* ignore */ }
      }, 300);
      Alert.alert('Success', 'Profile updated successfully!');
    } catch (e: any) {
      console.error('Save error:', e);
      Alert.alert('Error', e.response?.data?.message || 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.errorContainer}>
        <Ionicons name="person-remove-outline" size={80} color="#FF3B30" />
        <Text style={styles.errorText}>No user data found</Text>
        <TouchableOpacity style={styles.retryButton} onPress={loadUserData}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Animatable.View animation="fadeInDown" duration={800}>
            <Text style={styles.headerTitle}>Profile</Text>
            <Text style={styles.headerSubtitle}>Manage your account information</Text>
          </Animatable.View>
        </View>

        {/* Profile Photo Section */}
        <Animatable.View animation="fadeInUp" duration={800} delay={200} style={styles.photoSection}>
          <View style={styles.photoContainer}>
            {user.foto_url ? (
              <Image 
                source={{ uri: user.foto_url }} 
                style={styles.profileImage} 
              />
            ) : (
              <View style={styles.defaultPhoto}>
                <Ionicons name="person" size={60} color="#FFF" />
              </View>
            )}
            
            <TouchableOpacity 
              style={styles.changePhotoButton}
              onPress={pickImage}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <>
                  <Ionicons name="camera" size={20} color="#FFF" />
                  <Text style={styles.changePhotoText}>Change Photo</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </Animatable.View>

        {/* User Info Card */}
        <Animatable.View animation="fadeInUp" duration={800} delay={300} style={styles.infoCard}>
          <View style={styles.cardHeader}>
            <Ionicons name="information-circle" size={24} color="#007AFF" />
            <Text style={styles.cardTitle}>Personal Information</Text>
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.inputLabelContainer}>
              <Ionicons name="person-outline" size={18} color="#666" />
              <Text style={styles.inputLabel}>Full Name</Text>
            </View>
            <TextInput
              value={name}
              onChangeText={setName}
              style={styles.input}
              placeholder="Enter your full name"
              placeholderTextColor="#999"
            />
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.inputLabelContainer}>
              <MaterialIcons name="email" size={18} color="#666" />
              <Text style={styles.inputLabel}>Email</Text>
            </View>
            <TextInput
              value={email}
              onChangeText={setEmail}
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor="#999"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.inputLabelContainer}>
              <FontAwesome5 name="map-marker-alt" size={16} color="#666" />
              <Text style={styles.inputLabel}>Address</Text>
            </View>
            <TextInput
              value={alamat}
              onChangeText={setAlamat}
              style={[styles.input, styles.textArea]}
              placeholder="Enter your address"
              placeholderTextColor="#999"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>
        </Animatable.View>

        {/* Academic Info Card */}
        <Animatable.View animation="fadeInUp" duration={800} delay={400} style={styles.infoCard}>
          <View style={styles.cardHeader}>
            <Ionicons name="school" size={24} color="#007AFF" />
            <Text style={styles.cardTitle}>Academic Information</Text>
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.inputLabelContainer}>
              <Feather name="hash" size={18} color="#666" />
              <Text style={styles.inputLabel}>NIM</Text>
            </View>
            <TextInput
              value={nim}
              onChangeText={setNim}
              style={styles.input}
              placeholder="Enter your NIM"
              placeholderTextColor="#999"
              keyboardType="number-pad"
            />
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.inputLabelContainer}>
              <Ionicons name="people" size={18} color="#666" />
              <Text style={styles.inputLabel}>Role</Text>
            </View>
            <View style={{ paddingVertical: 8 }}>
              <Text style={styles.readonlyText}>{(user?.role || 'mahasiswa') === 'mahasiswa' ? 'Mahasiswa' : 'Dosen'}</Text>
            </View>
          </View>

          <View style={styles.inputGroup}>
            <View style={styles.inputLabelContainer}>
              <Ionicons name="layers" size={18} color="#666" />
              <Text style={styles.inputLabel}>Kelas</Text>
            </View>
            <View style={styles.roleContainer}>
              <TouchableOpacity
                style={[styles.roleButton, (user?.kelas || 'R') === 'R' && styles.roleButtonActive]}
                onPress={() => setLocalUser((prev: any) => ({ ...prev, kelas: 'R' }))}
              >
                <Text style={[styles.roleText, (user?.kelas || 'R') === 'R' && styles.roleTextActive]}>Reguler</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleButton, user?.kelas === 'NR' && styles.roleButtonActive]}
                onPress={() => setLocalUser((prev: any) => ({ ...prev, kelas: 'NR' }))}
              >
                <Text style={[styles.roleText, user?.kelas === 'NR' && styles.roleTextActive]}>Non Reguler</Text>
              </TouchableOpacity>
            </View>
          </View>


        </Animatable.View>

        {/* Save Button */}
        <Animatable.View animation="fadeInUp" duration={800} delay={500} style={styles.saveContainer}>
          <TouchableOpacity
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFF" size="small" />
            ) : (
              <>
                <Ionicons name="save-outline" size={22} color="#FFF" />
                <Text style={styles.saveButtonText}>Save Changes</Text>
              </>
            )}
          </TouchableOpacity>
          

        </Animatable.View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>Last updated: {new Date().toLocaleDateString()}</Text>
          <Text style={styles.versionText}>SIAKAD Mobile v2.0</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 20 : 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    padding: 20,
  },
  errorText: {
    fontSize: 18,
    color: '#FF3B30',
    marginTop: 16,
    marginBottom: 24,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 25,
  },
  retryButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
  },
  header: {
    marginBottom: 30,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#666',
  },
  photoSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  photoContainer: {
    alignItems: 'center',
  },
  profileImage: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 4,
    borderColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  defaultPhoto: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: '#FFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  changePhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 25,
    marginTop: 16,
    gap: 8,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  changePhotoText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '600',
  },
  infoCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    gap: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
  },
  input: {
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1C1C1E',
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  saveContainer: {
    marginTop: 10,
    marginBottom: 40,
    alignItems: 'center',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 32,
    width: '100%',
    gap: 12,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 16,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '600',
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  logoutButtonText: {
    color: '#FF3B30',
    fontSize: 16,
    fontWeight: '500',
  },
  footer: {
    alignItems: 'center',
    paddingBottom: 30,
    marginTop: 10,
  },
  footerText: {
    fontSize: 12,
    color: '#8E8E93',
    marginBottom: 4,
  },
  versionText: {
    fontSize: 11,
    color: '#C7C7CC',
  },

  /* Role & Kelas selector styles */
  roleContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  roleButton: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFF',
    marginRight: 8,
  },
  roleButtonActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  roleText: {
    color: '#666',
    fontWeight: '600',
  },
  roleTextActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  readonlyText: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '600',
  },
});
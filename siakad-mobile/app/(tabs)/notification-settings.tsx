import React, { useEffect, useState } from 'react';
import { 
  SafeAreaView,
  View, 
  Text, 
  StyleSheet, 
  ScrollView,
  TouchableOpacity, 
  ActivityIndicator, 
  TextInput,
  Switch,
  Alert,
  Dimensions
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api from '../lib/api';
import dayjs from 'dayjs';

const { width } = Dimensions.get('window');

export default function NotificationSettingsScreen() {
  const router = useRouter();
  const [setting, setSetting] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [morningText, setMorningText] = useState('06:00');
  const [afternoonText, setAfternoonText] = useState('15:00');
  const [isMorningEnabled, setIsMorningEnabled] = useState(true);
  const [isAfternoonEnabled, setIsAfternoonEnabled] = useState(true);
  const [isPushEnabled, setIsPushEnabled] = useState(true);
  const [isEmailEnabled, setIsEmailEnabled] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [serverErrors, setServerErrors] = useState<string[] | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    try {
      const resp = await api.get('/notification-settings');
      const data = resp.data;
      setSetting(data);
      
      if (data.morning_time) {
        setMorningText(data.morning_time.slice(0,5));
      }
      if (data.afternoon_time) {
        setAfternoonText(data.afternoon_time.slice(0,5));
      }
      if (typeof data.morning_enabled !== 'undefined') {
        setIsMorningEnabled(data.morning_enabled);
      }
      if (typeof data.afternoon_enabled !== 'undefined') {
        setIsAfternoonEnabled(data.afternoon_enabled);
      }
      if (typeof data.push_enabled !== 'undefined') {
        setIsPushEnabled(data.push_enabled);
      }
      if (typeof data.email_enabled !== 'undefined') {
        setIsEmailEnabled(data.email_enabled);
      }
    } catch (e) {
      console.warn('Error loading settings:', e);
    } finally { 
      setLoading(false); 
    }
  }

  function validateTime(time: string): boolean {
    const regex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    return regex.test(time);
  }

  async function save() {
    // Validate times
    if (!validateTime(morningText)) {
      Alert.alert('Format Waktu Salah', 'Format waktu pagi tidak valid. Gunakan format HH:mm (contoh: 06:00)');
      return;
    }
    
    if (!validateTime(afternoonText)) {
      Alert.alert('Format Waktu Salah', 'Format waktu siang tidak valid. Gunakan format HH:mm (contoh: 15:00)');
      return;
    }

    // reset previous server errors and success state
    setServerErrors(null);
    setSaveSuccess(false);
    setIsSaving(true);
    try {
      // Server expects time in format H:i (HH:mm) - send exactly that
      const payload = {
        morning_time: morningText,
        afternoon_time: afternoonText,
        // Server model currently uses a single `enabled` flag to indicate notification scheduling.
        // Set it if either morning or afternoon notifications are enabled.
        enabled: Boolean(isMorningEnabled || isAfternoonEnabled),
        // Keep push/email flags for future backend enhancements; server will ignore unknown keys but
        // keeping them allows us to later map them server-side.
        push_enabled: isPushEnabled,
        email_enabled: isEmailEnabled,
      };

      const resp = await api.post('/notification-settings', payload);
      setSetting(resp.data);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      setServerErrors(null);
      
      Alert.alert(
        'Berhasil',
        'Pengaturan notifikasi berhasil disimpan',
        [{ text: 'OK' }]
      );
    } catch (e: any) {
      console.warn('Save error:', e);

      if (e?.response?.status === 422 && e?.response?.data?.errors) {
        const errsObj = e.response.data.errors;
        const allMsgs: string[] = [];
        Object.keys(errsObj).forEach((k) => {
          const arr = errsObj[k];
          if (Array.isArray(arr)) allMsgs.push(...arr.map((x: any) => String(x)));
        });
        setServerErrors(allMsgs);
        Alert.alert('Gagal Menyimpan', allMsgs.join('\n'));
      } else {
        Alert.alert(
          'Gagal Menyimpan',
          e.response?.data?.message || 'Terjadi kesalahan saat menyimpan pengaturan',
          [{ text: 'OK' }]
        );
      }
    } finally {
      setIsSaving(false);
    }
  }

  function renderTimeInput(label: string, value: string, onChange: (text: string) => void, enabled: boolean, onToggle: () => void) {
    return (
      <View style={styles.timeSettingCard}>
        <View style={styles.timeSettingHeader}>
          <View style={styles.settingTitleContainer}>
            <Ionicons 
              name={enabled ? "notifications" : "notifications-off"} 
              size={22} 
              color={enabled ? "#4CAF50" : "#9E9E9E"} 
            />
            <Text style={styles.settingTitle}>{label}</Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={onToggle}
            trackColor={{ false: '#D1D5DB', true: '#4CAF50' }}
            thumbColor="#FFFFFF"
            ios_backgroundColor="#D1D5DB"
          />
        </View>
        
        {enabled && (
          <View style={styles.timeInputContainer}>
            <Text style={styles.timeLabel}>Waktu:</Text>
            <View style={styles.timeInputWrapper}>
              <Ionicons name="time-outline" size={20} color="#666" style={styles.timeIcon} />
              <TextInput
                style={styles.timeInput}
                value={value}
                onChangeText={onChange}
                placeholder="HH:mm"
                placeholderTextColor="#999"
                keyboardType="numbers-and-punctuation"
                maxLength={5}
                editable={enabled}
              />
            </View>
            <Text style={styles.timeHint}>Format 24 jam (contoh: 06:00 atau 15:30)</Text>
          </View>
        )}
      </View>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#2196F3" />
          <Text style={styles.loadingText}>Memuat pengaturan...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Pengaturan Notifikasi</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView 
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Info Card */}
        <View style={styles.infoCard}>
          <Ionicons name="information-circle" size={24} color="#2196F3" />
          <Text style={styles.infoText}>
            Atur waktu dan preferensi notifikasi untuk jadwal kuliah Anda
          </Text>
        </View>

        {/* Time Settings */}
        <View style={styles.settingsSection}>
          <Text style={styles.sectionTitle}>Waktu Notifikasi Harian</Text>
          <Text style={styles.sectionDescription}>
            Notifikasi akan dikirim pada waktu yang telah ditentukan
          </Text>
          
          {renderTimeInput(
            "Notifikasi Pagi", 
            morningText, 
            setMorningText, 
            isMorningEnabled, 
            () => setIsMorningEnabled(!isMorningEnabled)
          )}
          
          <View style={styles.divider} />
          
          {renderTimeInput(
            "Notifikasi Siang", 
            afternoonText, 
            setAfternoonText, 
            isAfternoonEnabled, 
            () => setIsAfternoonEnabled(!isAfternoonEnabled)
          )}
        </View>

        {/* Notification Methods */}
        <View style={styles.settingsSection}>
          <Text style={styles.sectionTitle}>Metode Notifikasi</Text>
          <Text style={styles.sectionDescription}>
            Pilih cara Anda menerima notifikasi
          </Text>
          
          <View style={styles.methodCard}>
            <View style={styles.methodRow}>
              <View style={styles.methodInfo}>
                <View style={styles.methodIconContainer}>
                  <Ionicons name="phone-portrait" size={20} color="#2196F3" />
                </View>
                <View>
                  <Text style={styles.methodTitle}>Push Notification</Text>
                  <Text style={styles.methodDescription}>Notifikasi di perangkat mobile</Text>
                </View>
              </View>
              <Switch
                value={isPushEnabled}
                onValueChange={() => setIsPushEnabled(!isPushEnabled)}
                trackColor={{ false: '#D1D5DB', true: '#2196F3' }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
          
          <View style={[styles.methodCard, { marginTop: 12 }]}>
            <View style={styles.methodRow}>
              <View style={styles.methodInfo}>
                <View style={styles.methodIconContainer}>
                  <Ionicons name="mail" size={20} color="#FF9800" />
                </View>
                <View>
                  <Text style={styles.methodTitle}>Email</Text>
                  <Text style={styles.methodDescription}>Notifikasi melalui email</Text>
                </View>
              </View>
              <Switch
                value={isEmailEnabled}
                onValueChange={() => setIsEmailEnabled(!isEmailEnabled)}
                trackColor={{ false: '#D1D5DB', true: '#FF9800' }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
        </View>

        {/* Preview */}
        <View style={styles.previewCard}>
          <Text style={styles.previewTitle}>Pratinjau Jadwal Hari Ini</Text>
          <View style={styles.previewContent}>
            <Ionicons name="calendar" size={24} color="#666" />
            <Text style={styles.previewText}>
              {isMorningEnabled && isAfternoonEnabled ? 
                `Notifikasi akan dikirim pukul ${morningText} dan ${afternoonText}` :
                isMorningEnabled ? 
                `Notifikasi akan dikirim pukul ${morningText}` :
                isAfternoonEnabled ?
                `Notifikasi akan dikirim pukul ${afternoonText}` :
                'Notifikasi dinonaktifkan'
              }
            </Text>
          </View>

          {/* Inline success banner */}
          {saveSuccess && (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>Pengaturan notifikasi berhasil disimpan</Text>
            </View>
          )}

          {/* Server-side validation errors (if any) */}
          {serverErrors && serverErrors.length > 0 && (
            <View style={styles.errorBox}>
              {serverErrors.map((err, idx) => (
                <Text key={idx} style={styles.errorText}>• {err}</Text>
              ))}
            </View>
          )}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={[styles.actionButton, styles.secondaryButton]}
            onPress={() => router.back()}
            disabled={isSaving}
          >
            <Ionicons name="close" size={20} color="#666" />
            <Text style={styles.secondaryButtonText}>Batal</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.primaryButton]}
            onPress={save}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <>
                <Ionicons name="save" size={20} color="#FFF" />
                <Text style={styles.primaryButtonText}>Simpan</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E9ECF2',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  headerRightPlaceholder: {
    width: 32,
  },
  container: {
    padding: 16,
    paddingBottom: 32,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  successBanner: {
    marginTop: 12,
    backgroundColor: '#E6FFEF',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#34C759',
  },
  successText: {
    color: '#064E3B',
    fontWeight: '600',
  },
  errorBox: {
    marginTop: 12,
    backgroundColor: '#FFF5F5',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  errorText: {
    color: '#991B1B',
    fontSize: 13,
    marginBottom: 4,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#E8F4FF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 24,
    gap: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: '#2196F3',
  },
  settingsSection: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 4,
  },
  sectionDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 20,
  },
  timeSettingCard: {
    backgroundColor: '#F8F9FC',
    borderRadius: 12,
    padding: 16,
  },
  timeSettingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  settingTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  timeInputContainer: {
    marginTop: 8,
  },
  timeLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 8,
  },
  timeInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 48,
  },
  timeIcon: {
    marginRight: 10,
  },
  timeInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
    paddingVertical: 4,
  },
  timeHint: {
    fontSize: 12,
    color: '#999',
    marginTop: 6,
    marginLeft: 4,
  },
  divider: {
    height: 1,
    backgroundColor: '#E9ECF2',
    marginVertical: 16,
  },
  methodCard: {
    backgroundColor: '#F8F9FC',
    borderRadius: 12,
    padding: 16,
  },
  methodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  methodInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  methodIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(33, 150, 243, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  methodTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  methodDescription: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  previewCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#E9ECF2',
  },
  previewTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#333',
    marginBottom: 12,
  },
  previewContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  previewText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: '#666',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
  },
  primaryButton: {
    backgroundColor: '#2196F3',
  },
  primaryButtonText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  secondaryButtonText: {
    color: '#666',
    fontSize: 15,
    fontWeight: '600',
  },
});
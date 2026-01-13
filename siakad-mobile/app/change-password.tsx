import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  SafeAreaView,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import api from '../app/lib/api';
import { getUser, setUser } from '../app/lib/auth';
import { Ionicons } from '@expo/vector-icons';

export default function ChangePasswordScreen() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    oldPassword: '',
    password: '',
    passwordConfirm: '',
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errors, setErrors] = useState({
    oldPassword: '',
    password: '',
    passwordConfirm: '',
  });
  const [showPassword, setShowPassword] = useState({
    old: false,
    new: false,
    confirm: false,
  });

  const validateForm = useCallback(() => {
    const newErrors = {
      oldPassword: '',
      password: '',
      passwordConfirm: '',
    };
    let isValid = true;

    if (!formData.oldPassword.trim()) {
      newErrors.oldPassword = 'Password lama wajib diisi';
      isValid = false;
    }

    if (!formData.password.trim()) {
      newErrors.password = 'Password baru wajib diisi';
      isValid = false;
    } else if (formData.password.length < 8) {
      newErrors.password = 'Password minimal 8 karakter';
      isValid = false;
    } else if (formData.password === formData.oldPassword) {
      newErrors.password = 'Password baru tidak boleh sama dengan password lama';
      isValid = false;
    }

    if (!formData.passwordConfirm.trim()) {
      newErrors.passwordConfirm = 'Konfirmasi password wajib diisi';
      isValid = false;
    } else if (formData.password !== formData.passwordConfirm) {
      newErrors.passwordConfirm = 'Konfirmasi password tidak cocok';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  }, [formData]);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const localUser = await getUser();
        
        if (localUser) {
          if (!localUser?.must_change_password) {
            router.replace('/(tabs)');
            return;
          }
          return;
        }

        try {
          const resp = await api.get('/me');
          const user = resp.data;
          if (!user?.must_change_password) {
            router.replace('/(tabs)');
          }
        } catch (err: any) {
          const status = err?.response?.status;
          const data = err?.response?.data || {};
          
          if (status === 403 && (data?.force_change_password || data?.message === 'change_password_required')) {
            return;
          }
          
          if (status === 401) {
            router.replace('/login');
          }
        }
      } catch (error) {
        console.error('Auth check error:', error);
        router.replace('/login');
      }
    };

    checkAuth();
  }, []);

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    
    // Clear error when user starts typing
    if (errors[field as keyof typeof errors]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleChangePassword = async () => {
    if (!validateForm()) {
      return;
    }

    setLoading(true);
    try {
      // Additional client-side validation
      const localUser = await getUser();
      if (localUser && formData.password === localUser.nim) {
        Alert.alert('Error', 'Password baru tidak boleh sama dengan NIM');
        setLoading(false);
        return;
      }

      const response = await api.post('/auth/change-password', {
        old_password: formData.oldPassword,
        password: formData.password,
        password_confirmation: formData.passwordConfirm,
      });

      // Update local user cache
      if (localUser) {
        const updatedUser = { ...localUser, must_change_password: false };
        await setUser(updatedUser);
      }

      // Show success message
      setSuccess(true);
      
      // Redirect to dashboard after short delay (keep current session active)
      setTimeout(() => {
        setSuccess(false);
        router.replace('/(tabs)');
      }, 1500);

    } catch (error: any) {
      console.error('Change password error:', error);
      
      const response = error?.response;
      const data = response?.data || {};
      
      if (response?.status === 422 && data.errors) {
        // Handle validation errors from server
        const serverErrors = data.errors;
        const newErrors = { ...errors };
        
        if (serverErrors.old_password) {
          newErrors.oldPassword = serverErrors.old_password[0];
        }
        if (serverErrors.password) {
          newErrors.password = serverErrors.password[0];
        }
        
        setErrors(newErrors);
      } else if (response?.status === 400) {
        Alert.alert('Gagal', 'Password lama tidak sesuai');
      } else if (data?.message) {
        Alert.alert('Gagal', data.message);
      } else {
        Alert.alert('Error', 'Terjadi kesalahan. Silakan coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleShowPassword = (field: keyof typeof showPassword) => {
    setShowPassword(prev => ({ ...prev, [field]: !prev[field] }));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen 
        options={{ 
          title: 'Ganti Password',
          headerBackVisible: false,
        }} 
      />
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
      >
        <ScrollView 
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.container}>
            <View style={styles.header}>
              <Ionicons name="key-outline" size={64} color="#007AFF" />
              <Text style={styles.title}>Ganti Password</Text>
              <Text style={styles.subtitle}>
                Untuk keamanan akun Anda, silakan buat password baru
              </Text>
            </View>

            <View style={styles.form}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Password Lama</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={[
                      styles.input,
                      errors.oldPassword && styles.inputError
                    ]}
                    placeholder="Masukkan password lama"
                    secureTextEntry={!showPassword.old}
                    value={formData.oldPassword}
                    onChangeText={(value) => handleInputChange('oldPassword', value)}
                    editable={!loading}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => toggleShowPassword('old')}
                  >
                    <Ionicons
                      name={showPassword.old ? 'eye-off' : 'eye'}
                      size={20}
                      color="#666"
                    />
                  </TouchableOpacity>
                </View>
                {errors.oldPassword ? (
                  <Text style={styles.errorText}>{errors.oldPassword}</Text>
                ) : null}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Password Baru</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={[
                      styles.input,
                      errors.password && styles.inputError
                    ]}
                    placeholder="Masukkan password baru"
                    secureTextEntry={!showPassword.new}
                    value={formData.password}
                    onChangeText={(value) => handleInputChange('password', value)}
                    editable={!loading}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => toggleShowPassword('new')}
                  >
                    <Ionicons
                      name={showPassword.new ? 'eye-off' : 'eye'}
                      size={20}
                      color="#666"
                    />
                  </TouchableOpacity>
                </View>
                {errors.password ? (
                  <Text style={styles.errorText}>{errors.password}</Text>
                ) : (
                  <Text style={styles.helperText}>
                    Minimal 8 karakter, hindari menggunakan NIM
                  </Text>
                )}
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Konfirmasi Password Baru</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={[
                      styles.input,
                      errors.passwordConfirm && styles.inputError
                    ]}
                    placeholder="Ulangi password baru"
                    secureTextEntry={!showPassword.confirm}
                    value={formData.passwordConfirm}
                    onChangeText={(value) => handleInputChange('passwordConfirm', value)}
                    editable={!loading}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => toggleShowPassword('confirm')}
                  >
                    <Ionicons
                      name={showPassword.confirm ? 'eye-off' : 'eye'}
                      size={20}
                      color="#666"
                    />
                  </TouchableOpacity>
                </View>
                {errors.passwordConfirm ? (
                  <Text style={styles.errorText}>{errors.passwordConfirm}</Text>
                ) : null}
              </View>

              <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleChangePassword}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={20} color="#FFF" />
                    <Text style={styles.buttonText}>Simpan Password Baru</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Success Modal */}
      {success && (
        <View style={styles.successOverlay}>
          <View style={styles.successModal}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={80} color="#34C759" />
            </View>
            <Text style={styles.successTitle}>Berhasil!</Text>
            <Text style={styles.successText}>
              Password berhasil diubah. Anda akan diarahkan ke dashboard.
            </Text>
            <ActivityIndicator style={styles.loadingIndicator} color="#007AFF" />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1C1C1E',
    marginTop: 16,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
  form: {
    width: '100%',
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E5EA',
    fontSize: 16,
    flex: 1,
  },
  inputError: {
    borderColor: '#FF3B30',
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  eyeButton: {
    position: 'absolute',
    right: 16,
    padding: 4,
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 14,
    marginTop: 4,
  },
  helperText: {
    color: '#8E8E93',
    fontSize: 14,
    marginTop: 4,
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    marginTop: 10,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  successOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  successModal: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 5,
  },
  successIcon: {
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 12,
  },
  successText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  loadingIndicator: {
    marginTop: 8,
  },
});
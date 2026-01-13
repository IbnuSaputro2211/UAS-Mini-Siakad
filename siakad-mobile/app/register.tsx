import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
  ScrollView,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api from '../app/lib/api';
import { getUser } from '../app/lib/auth';
import { validateForm, loginSchema, formatApiErrors, ValidationSchema } from '../app/lib/validation';

export default function RegisterScreen() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    nim: '',
    email: '',
    name: '',
    kelas: 'R', // default to R
  });
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const nimRef = useRef<TextInput | null>(null);
  const emailRef = useRef<TextInput | null>(null);
  const nameRef = useRef<TextInput | null>(null);

  // Schema validasi untuk register
  const registerSchema: ValidationSchema = {
    nim: {
      required: true,
      minLength: 3,
      message: 'NIM wajib diisi (minimal 3 karakter)',
    },
    email: [
      {
        required: true,
        message: 'Email wajib diisi',
      },
      {
        pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        message: 'Format email tidak valid',
      },
    ],
    name: {
      required: false, // Opsional
    },
    kelas: {
      required: true,
      message: 'Pilih kelas (R atau NR)'
    }
  }; 

  useEffect(() => {
    // Jika sudah login, redirect ke home
    const checkAuth = async () => {
      try {
        const user = await getUser();
        if (user) {
          router.replace('/(tabs)');
        }
      } catch (error) {
        // Ignore error, tetap di register screen
      }
    };

    checkAuth();
  }, []);

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    
    // Clear error ketika user mulai mengetik
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleBlur = (field: keyof typeof formData) => {
    setTouched(prev => ({ ...prev, [field]: true }));
    validateField(field);
  };

  const validateField = (field: keyof typeof formData) => {
    const fieldSchema = registerSchema[field];
    if (!fieldSchema) return;

    const rules = Array.isArray(fieldSchema) ? fieldSchema : [fieldSchema];
    const value = formData[field];

    let errorMessage: string | null = null;
    for (const rule of rules) {
      // Required validation
      if (rule.required && (!value || value.trim().length === 0)) {
        errorMessage = rule.message || `${field} wajib diisi`;
        break;
      }

      // Min length validation
      if (rule.minLength && value && value.length < rule.minLength) {
        errorMessage = rule.message || `${field} minimal ${rule.minLength} karakter`;
        break;
      }

      // Pattern validation
      if (rule.pattern && value && !rule.pattern.test(value)) {
        errorMessage = rule.message || `${field} tidak valid`;
        break;
      }
    }

    setErrors(prev => ({
      ...prev,
      [field]: errorMessage || '',
    }));
  };

  const validateAll = async (): Promise<boolean> => {
    const result = await validateForm(formData, registerSchema);
    setErrors(result.errors);
    
    // Mark all fields as touched
    const allTouched = Object.keys(formData).reduce((acc, key) => {
      acc[key] = true;
      return acc;
    }, {} as Record<string, boolean>);
    setTouched(allTouched);

    return result.isValid;
  }; 

  const handleRegister = async () => {
    // Dismiss keyboard
    Keyboard.dismiss();

    // Validasi form
    if (!(await validateAll())) {
      Alert.alert('Perhatian', 'Harap perbaiki kesalahan pada form');
      return;
    }

    setLoading(true);
    try {
      // Ensure kelas is valid locally before sending (should be also validated on server)
      if (!['R', 'NR'].includes(formData.kelas)) {
        Alert.alert('Perhatian', 'Pilih kelas R atau NR');
        setLoading(false);
        return;
      }

      const response = await api.post('/auth/register', {
        nim: formData.nim.trim(),
        email: formData.email.trim().toLowerCase(),
        name: formData.name.trim(),
        kelas: formData.kelas,
      });

      // Show success overlay and redirect to login
      setLoading(false);
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        router.replace('/login');
      }, 800);
    } catch (error: any) {
      console.error('Register error:', error);
      
      const response = error?.response;
      const data = response?.data || {};
      
      if (response?.status === 422 && data.errors) {
        // Format server validation errors
        const formattedErrors = formatApiErrors(data.errors);
        
        // Update errors state
        setErrors(prev => ({
          ...prev,
          ...formattedErrors,
        }));

        // Show alert with first error
        const firstError = Object.values(formattedErrors)[0];
        if (firstError) {
          Alert.alert('Registrasi Gagal', firstError);
        }
      } else if (response?.status === 409) {
        Alert.alert('Akun Sudah Ada', 'NIM atau email sudah terdaftar. Silakan gunakan data lain.');
      } else if (data?.message) {
        Alert.alert('Registrasi Gagal', data.message);
      } else {
        Alert.alert(
          'Koneksi Error',
          'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const goToLogin = () => {
    router.push('/login');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen 
        options={{ 
          title: 'Registrasi',
          headerBackTitle: 'Kembali',
        }} 
      />
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 0}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView 
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.container}>
              {/* Header Section */}
              <View style={styles.header}>
                <View style={styles.iconContainer}>
                  <Ionicons name="person-add" size={60} color="#007AFF" />
                </View>
                <Text style={styles.title}>Buat Akun Baru</Text>
                <Text style={styles.subtitle}>
                  Daftarkan diri Anda untuk mengakses layanan
                </Text>
              </View>

              {/* Form Section */}
              <View style={styles.form}>
                {/* NIM Input */}
                <Pressable style={styles.inputGroup} onPress={() => nimRef.current?.focus()} android_ripple={{ color: 'rgba(0,0,0,0.03)' }}>
                  <Text style={styles.label}>
                    NIM <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    ref={nimRef}
                    style={[
                      styles.input,
                      touched.nim && errors.nim && styles.inputError,
                      touched.nim && !errors.nim && styles.inputSuccess,
                    ]}
                    placeholder="Masukkan NIM Anda"
                    value={formData.nim}
                    onChangeText={(value) => handleInputChange('nim', value)}
                    onBlur={() => handleBlur('nim')}
                    editable={!loading}
                    keyboardType="number-pad"
                    autoCapitalize="none"
                    maxLength={20}
                  />
                  {touched.nim && errors.nim ? (
                    <View style={styles.errorContainer}>
                      <Ionicons name="alert-circle" size={16} color="#FF3B30" />
                      <Text style={styles.errorText}>{errors.nim}</Text>
                    </View>
                  ) : touched.nim && !errors.nim ? (
                    <View style={styles.successContainer}>
                      <Ionicons name="checkmark-circle" size={16} color="#34C759" />
                      <Text style={styles.successText}>NIM valid</Text>
                    </View>
                  ) : null}
                  {!touched.nim && (
                    <Text style={styles.helperText}>
                      Gunakan NIM Anda yang terdaftar
                    </Text>
                  )}
                </Pressable>

                {/* Email Input */}
                <Pressable style={styles.inputGroup} onPress={() => emailRef.current?.focus()} android_ripple={{ color: 'rgba(0,0,0,0.03)' }}>
                  <Text style={styles.label}>
                    Email <Text style={styles.required}>*</Text>
                  </Text>
                  <TextInput
                    ref={emailRef}
                    style={[
                      styles.input,
                      touched.email && errors.email && styles.inputError,
                      touched.email && !errors.email && styles.inputSuccess,
                    ]}
                    placeholder="contoh: nama@email.com"
                    value={formData.email}
                    onChangeText={(value) => handleInputChange('email', value)}
                    onBlur={() => handleBlur('email')}
                    editable={!loading}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  {touched.email && errors.email ? (
                    <View style={styles.errorContainer}>
                      <Ionicons name="alert-circle" size={16} color="#FF3B30" />
                      <Text style={styles.errorText}>{errors.email}</Text>
                    </View>
                  ) : touched.email && !errors.email ? (
                    <View style={styles.successContainer}>
                      <Ionicons name="checkmark-circle" size={16} color="#34C759" />
                      <Text style={styles.successText}>Email valid</Text>
                    </View>
                  ) : null}
                </Pressable>

                {/* Name Input */}
                <Pressable style={styles.inputGroup} onPress={() => nameRef.current?.focus()} android_ripple={{ color: 'rgba(0,0,0,0.03)' }}>
                  <Text style={styles.label}>Nama Lengkap</Text>
                  <TextInput
                    ref={nameRef}
                    style={[
                      styles.input,
                      touched.name && errors.name && styles.inputError,
                    ]}
                    placeholder="Masukkan nama lengkap (opsional)"
                    value={formData.name}
                    onChangeText={(value) => handleInputChange('name', value)}
                    onBlur={() => handleBlur('name')}
                    editable={!loading}
                    autoCapitalize="words"
                  />
                  {touched.name && errors.name ? (
                    <View style={styles.errorContainer}>
                      <Ionicons name="alert-circle" size={16} color="#FF3B30" />
                      <Text style={styles.errorText}>{errors.name}</Text>
                    </View>
                  ) : (
                    <Text style={styles.helperText}>
                      Isi nama lengkap untuk keperluan administrasi
                    </Text>
                  )}
                </Pressable>

                {/* Kelas Selection (R / NR) */}
                <View style={{ marginBottom: 10 }}>
                  <Text style={styles.label}>Pilih Kelas <Text style={styles.required}>*</Text></Text>
                  <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
                    <TouchableOpacity
                      onPress={() => { setFormData(prev => ({ ...prev, kelas: 'R' })); setTouched(prev => ({ ...prev, kelas: true })); }}
                      style={[
                        styles.kelasButton,
                        formData.kelas === 'R' && styles.kelasButtonActive,
                      ]}
                      disabled={loading}
                    >
                      <Text style={[styles.kelasButtonText, formData.kelas === 'R' && styles.kelasButtonTextActive]}>R</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => { setFormData(prev => ({ ...prev, kelas: 'NR' })); setTouched(prev => ({ ...prev, kelas: true })); }}
                      style={[
                        styles.kelasButton,
                        formData.kelas === 'NR' && styles.kelasButtonActive,
                      ]}
                      disabled={loading}
                    >
                      <Text style={[styles.kelasButtonText, formData.kelas === 'NR' && styles.kelasButtonTextActive]}>NR</Text>
                    </TouchableOpacity>
                  </View>

                  {touched.kelas && errors.kelas ? (
                    <View style={styles.errorContainer}>
                      <Ionicons name="alert-circle" size={16} color="#FF3B30" />
                      <Text style={styles.errorText}>{errors.kelas}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Info Box */}
                <View style={styles.infoBox}>
                  <Ionicons name="information-circle" size={20} color="#007AFF" />
                  <Text style={styles.infoText}>
                    Password awal akan diatur sama dengan NIM Anda. Setelah login pertama, 
                    Anda akan diminta untuk mengganti password demi keamanan akun.
                  </Text>
                </View>

                {/* Register Button */}
                <TouchableOpacity
                  style={[styles.registerButton, loading && styles.buttonDisabled]}
                  onPress={handleRegister}
                  disabled={loading}
                  activeOpacity={0.8}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <>
                      <Ionicons name="person-add" size={20} color="#FFF" />
                      <Text style={styles.registerButtonText}>Daftar Sekarang</Text>
                    </>
                  )}
                </TouchableOpacity>

                {success && (
                  <View style={styles.successOverlay} pointerEvents="none">
                    <View style={styles.successModal}>
                      <Ionicons name="checkmark-circle" size={72} color="#34C759" />
                      <Text style={styles.successTitle}>Registrasi Berhasil</Text>
                      <Text style={styles.successModalText}>Akun berhasil dibuat. Silakan login.</Text>
                    </View>
                  </View>
                )}

                {/* Login Link */}
                <View style={styles.loginContainer}>
                  <Text style={styles.loginText}>Sudah punya akun?</Text>
                  <TouchableOpacity onPress={goToLogin} disabled={loading}>
                    <Text style={styles.loginLink}>Login di sini</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Footer */}
              <View style={styles.footer}>
                <Text style={styles.footerText}>
                  Dengan mendaftar, Anda menyetujui{' '}
                  <Text style={styles.footerLink}>Syarat & Ketentuan</Text> yang berlaku.
                </Text>
              </View>
            </View>
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  kelasButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFF',
  },
  kelasButtonActive: {
    backgroundColor: '#007AFF',
    borderColor: '#007AFF',
  },
  kelasButtonText: {
    color: '#111827',
    fontWeight: '600',
  },
  kelasButtonTextActive: {
    color: '#FFFFFF',
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardAvoid: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#F0F7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#8E8E93',
    textAlign: 'center',
    lineHeight: 22,
  },
  form: {
    marginBottom: 24,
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
  required: {
    color: '#FF3B30',
  },
  input: {
    backgroundColor: '#F2F2F7',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inputError: {
    borderColor: '#FF3B30',
    backgroundColor: '#FFF2F2',
  },
  inputSuccess: {
    borderColor: '#34C759',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  errorText: {
    color: '#FF3B30',
    fontSize: 14,
    marginLeft: 6,
  },
  successContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  successText: {
    color: '#34C759',
    fontSize: 14,
    marginLeft: 6,
  },
  helperText: {
    color: '#8E8E93',
    fontSize: 14,
    marginTop: 6,
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#F0F7FF',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    alignItems: 'flex-start',
  },
  infoText: {
    flex: 1,
    color: '#007AFF',
    fontSize: 14,
    lineHeight: 20,
    marginLeft: 12,
  },
  registerButton: {
    backgroundColor: '#007AFF',
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  registerButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    paddingVertical: 8,
  },
  loginText: {
    color: '#8E8E93',
    fontSize: 15,
    marginRight: 4,
  },
  loginLink: {
    color: '#007AFF',
    fontSize: 15,
    fontWeight: '600',
  },
  footer: {
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
  },
  footerText: {
    color: '#8E8E93',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  footerLink: {
    color: '#007AFF',
    fontWeight: '500',
  },

  // success overlay (sweetalert-like)
  successOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  successModal: { backgroundColor: '#FFF', padding: 22, borderRadius: 12, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 8, elevation: 10 },
  successTitle: { fontSize: 20, fontWeight: '700', marginTop: 8 },
  successModalText: { color: '#666', marginTop: 6 },
});
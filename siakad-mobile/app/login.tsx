import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { 
  Alert, 
  KeyboardAvoidingView, 
  Platform, 
  StyleSheet, 
  TextInput, 
  View, 
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image
} from 'react-native';
import { login as doLogin } from '../app/lib/auth';
import api, { API_URL, resolveAndSetApiUrl } from '../app/lib/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { registerForPushNotificationsAsync, registerDeviceWithServer } from '../app/lib/notifications';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Animatable from 'react-native-animatable';

export default function LoginScreen() {
  const router = useRouter();
  const [nim, setNim] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  // Attempt the actual login call and return { ok, user } on success
  async function attemptLogin() {
    try {
      setErrorMsg(null);
      console.log('login: calling doLogin', { nim });
      const { token, user } = await doLogin(nim, password);
      console.log('login: doLogin returned token', token, 'user:', user?.nim);

      // verify that token was persisted to AsyncStorage
      try {
        const stored = await AsyncStorage.getItem('token');
        console.log('login: returned token=', token, 'stored token=', stored);
        if (!stored || stored !== token) {
          setErrorMsg('Token not saved to local storage — cannot navigate');
          return { ok: false };
        }
      } catch (err) {
        console.warn('AsyncStorage read failed', err);
        setErrorMsg('Could not verify token persistence — check logs');
        return { ok: false };
      }

      // register push token (do not block navigation on registration)
      (async () => {
        try {
          const expoToken = await registerForPushNotificationsAsync();
          registerDeviceWithServer(expoToken).catch((err) => console.warn('Device register failed', err));

          // On Expo Go we do not use native FCM. If running in a standalone build, consider
          // obtaining a platform native token and registering it separately in a custom flow.
        } catch (err) {
          console.warn('Push registration failed', err);
        }
      })();

      return { ok: true, user };
    } catch (e: any) {
      console.warn('login attempt failed', e);
      if (e?.response) {
        const status = e.response.status;
        const data = e.response.data || {};
        if (status === 401 || (data.message && String(data.message).toLowerCase().includes('credentials'))) {
          setErrorMsg('NIM atau password salah');
          return { ok: false };
        }
        if (status === 422 && data.errors) {
          const msgs = Object.values(data.errors).flat().join('\n');
          setErrorMsg(msgs || 'Validasi gagal');
          return { ok: false };
        }
        setErrorMsg(data.message || JSON.stringify(data) || String(e.message));
        return { ok: false };
      }
      setErrorMsg('Network error: backend unreachable');
      return { ok: false };
    }
  }

  async function handleLogin() {
    if (!nim.trim() || !password.trim()) {
      Alert.alert('Login Gagal', 'Mohon masukkan NIM dan password');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    // Ensure API URL is resolved first (helps web / proxied setups) so the preflight
    // doesn't hit an incorrect default like 10.0.2.2 when running in browser.
    try {
      try {
        await resolveAndSetApiUrl();
      } catch (e) {
        console.warn('login: resolveAndSetApiUrl failed', e);
      }

      // quick backend preflight to fail fast if backend is unreachable
      console.log('login: preflight -> GET /test');
      await api.get('/test', { timeout: 3000 });
      console.log('login: preflight ok');
    } catch (err: any) {
      console.warn('login: preflight failed', err);
      // Offer choices to user: try login anyway or cancel
      Alert.alert(
        'Koneksi Gagal', 
        `Tidak dapat terhubung ke server ${API_URL}.`, 
        [
          { 
            text: 'Coba Login Tetap', 
            onPress: async () => {
              setLoading(true);
              const res = await attemptLogin();
              setLoading(false);
              if (res.ok) {
                if (res.user?.must_change_password) {
                  router.replace('/change-password');
                } else {
                  router.replace('/(tabs)');
                }
              }
            } 
          },
          { text: 'Batal', style: 'cancel' },
        ]
      );
      setLoading(false);
      return;
    }

    // do actual login
    const res = await attemptLogin();
    if (res.ok) {
      if (res.user?.must_change_password) {
        router.replace('/change-password');
      } else {
        router.replace('/(tabs)');
      }
    }
    setLoading(false);
  }



  const handleDemoLogin = (demoType: 'mahasiswa' | 'admin') => {
    const credentials = {
      mahasiswa: { nim: '676767', password: '67676789' },
      admin: { nim: 'dosen', password: 'admin1234' }
    };
    
    setNim(credentials[demoType].nim);
    setPassword(credentials[demoType].password);
    Alert.alert('Demo Login', `Kredensial ${demoType} telah diisi. Silakan klik Login.`);
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Stack.Screen 
        options={{ 
          title: 'Login',
          headerShown: false
        }} 
      />
      
      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header dengan Animasi */}
        <Animatable.View 
          animation="fadeInDown" 
          duration={1000}
          style={styles.headerContainer}
        >
          <View style={styles.logoContainer}>
            <View style={styles.logoBackground}>
              <MaterialCommunityIcons name="school" size={60} color="#007AFF" />
            </View>
            <Text style={styles.appName}>SIAKAD</Text>
            <Text style={styles.appSubtitle}>Sistem Informasi Akademik</Text>
          </View>
        </Animatable.View>

        {/* Form Login */}
        <Animatable.View 
          animation="fadeInUp" 
          duration={800}
          delay={300}
          style={styles.formContainer}
        >
          <Text style={styles.welcomeText}>Selamat Datang</Text>
          <Text style={styles.instructionText}>Masuk ke akun Anda</Text>

          {/* Input NIM */}
          <View style={styles.inputWrapper}>
            <View style={styles.inputIcon}>
              <Ionicons name="person-outline" size={22} color="#666" />
            </View>
            <TextInput
              style={styles.input}
              placeholder="NIM / Username"
              placeholderTextColor="#999"
              value={nim}
              onChangeText={setNim}
              autoCapitalize="none"
              editable={!loading}
              selectionColor="#007AFF"
            />
          </View>

          {/* Input Password */}
          <View style={styles.inputWrapper}>
            <View style={styles.inputIcon}>
              <Ionicons name="lock-closed-outline" size={22} color="#666" />
            </View>
            <TextInput
              style={[styles.input, { paddingRight: 50 }]}
              placeholder="Password"
              placeholderTextColor="#999"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              editable={!loading}
              selectionColor="#007AFF"
            />
            <TouchableOpacity
              style={styles.passwordToggle}
              onPress={() => setShowPassword(!showPassword)}
              disabled={loading}
            >
              <Ionicons 
                name={showPassword ? 'eye-off-outline' : 'eye-outline'} 
                size={22} 
                color="#666" 
              />
            </TouchableOpacity>
          </View>



          {/* Error Message */}
          {errorMsg ? (
            <Animatable.View 
              animation="shake" 
              duration={500}
              style={styles.errorContainer}
            >
              <Ionicons name="alert-circle-outline" size={20} color="#FF3B30" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </Animatable.View>
          ) : null}

          {/* Login Button */}
          <TouchableOpacity
            style={[styles.loginButton, loading && styles.loginButtonDisabled]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#FFF" size="small" />
            ) : (
              <>
                <Ionicons name="log-in-outline" size={22} color="#FFF" />
                <Text style={styles.loginButtonText}>Login</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.dividerContainer}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>atau</Text>
            <View style={styles.divider} />
          </View>

          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <Text>Belum punya akun?</Text>
            <TouchableOpacity onPress={() => router.push('/register')}>
              <Text style={{ color: '#007AFF', marginTop: 6 }}>Daftar</Text>
            </TouchableOpacity>
          </View>

          {/* Demo Login */}
          <Text style={styles.demoTitle}>Coba Login Demo:</Text>
          <View style={styles.demoButtonsContainer}>
            <TouchableOpacity
              style={[styles.demoButton, styles.studentButton]}
              onPress={() => handleDemoLogin('mahasiswa')}
              disabled={loading}
              activeOpacity={0.7}
            >
              <Ionicons name="person-outline" size={20} color="#007AFF" />
              <Text style={styles.demoButtonText}>Mahasiswa</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.demoButton, styles.adminButton]}
              onPress={() => handleDemoLogin('admin')}
              disabled={loading}
              activeOpacity={0.7}
            >
              <Ionicons name="shield-outline" size={20} color="#34C759" />
              <Text style={styles.demoButtonText}>Dosen</Text>
            </TouchableOpacity>
          </View>

          {/* Info */}
          <View style={styles.infoContainer}>
            <Ionicons name="information-circle-outline" size={16} color="#666" />
            <Text style={styles.infoText}>
              Sistem ini terintegrasi dengan semua layanan kampus
            </Text>
          </View>
        </Animatable.View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>© 2024 Universitas Kita</Text>
          <Text style={styles.footerSubtext}>v2.0.0</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  scrollContent: {
    flexGrow: 1,
    padding: 24,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
  },
  headerContainer: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoContainer: {
    alignItems: 'center',
  },
  logoBackground: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 3,
    borderColor: 'rgba(0, 122, 255, 0.2)',
  },
  appName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#007AFF',
    marginBottom: 4,
  },
  appSubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  formContainer: {
    backgroundColor: '#FFF',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
    marginBottom: 30,
  },
  welcomeText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1C1C1E',
    marginBottom: 8,
    textAlign: 'center',
  },
  instructionText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 32,
    textAlign: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  inputIcon: {
    paddingLeft: 16,
    paddingRight: 12,
  },
  input: {
    flex: 1,
    height: 56,
    fontSize: 16,
    color: '#1C1C1E',
    paddingVertical: 16,
  },
  passwordToggle: {
    position: 'absolute',
    right: 16,
    padding: 8,
  },
  optionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 59, 48, 0.2)',
  },
  errorText: {
    color: '#FF3B30',
    marginLeft: 8,
    fontSize: 14,
    flex: 1,
  },
  loginButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#007AFF',
    borderRadius: 12,
    height: 56,
    marginBottom: 24,
    gap: 12,
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  loginButtonDisabled: {
    opacity: 0.7,
  },
  loginButtonText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '600',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E5EA',
  },
  dividerText: {
    marginHorizontal: 16,
    color: '#8E8E93',
    fontSize: 14,
  },
  demoTitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 16,
  },
  demoButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 24,
  },
  demoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    borderWidth: 1,
    minWidth: 120,
  },
  studentButton: {
    backgroundColor: 'rgba(0, 122, 255, 0.1)',
    borderColor: 'rgba(0, 122, 255, 0.3)',
  },
  adminButton: {
    backgroundColor: 'rgba(52, 199, 89, 0.1)',
    borderColor: 'rgba(52, 199, 89, 0.3)',
  },
  demoButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
  infoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: 'rgba(142, 142, 147, 0.1)',
    borderRadius: 8,
  },
  infoText: {
    fontSize: 13,
    color: '#666',
    flex: 1,
  },
  footer: {
    alignItems: 'center',
    paddingTop: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  footerText: {
    fontSize: 12,
    color: '#8E8E93',
    marginBottom: 4,
  },
  footerSubtext: {
    fontSize: 11,
    color: '#C7C7CC',
  },
});
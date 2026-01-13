// app/lib/validation.ts

/**
 * Interface untuk hasil validasi
 */
export interface ValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

/**
 * Interface untuk aturan validasi
 */
export interface ValidationRule {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  custom?: (value: string, fieldName: string, formData?: Record<string, any>) => string | null | Promise<string | null>; 
  message?: string;
}

/**
 * Interface untuk skema validasi
 */
export interface ValidationSchema {
  [field: string]: ValidationRule | ValidationRule[];
}

/**
 * Fungsi utilitas untuk memeriksa apakah value kosong
 */
export const isEmpty = (value: any): boolean => {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'object') return Object.keys(value).length === 0;
  return false;
};

/**
 * Validasi email
 */
export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validasi password strength
 */
export const validatePasswordStrength = (password: string): {
  isValid: boolean;
  score: number;
  suggestions: string[];
} => {
  const suggestions: string[] = [];
  let score = 0;

  // Minimum length
  if (password.length >= 8) score += 1;
  else suggestions.push('Minimal 8 karakter');

  // Contains uppercase
  if (/[A-Z]/.test(password)) score += 1;
  else suggestions.push('Gunakan huruf besar');

  // Contains lowercase
  if (/[a-z]/.test(password)) score += 1;
  else suggestions.push('Gunakan huruf kecil');

  // Contains numbers
  if (/\d/.test(password)) score += 1;
  else suggestions.push('Tambahkan angka');

  // Contains special characters
  if (/[!@#$%^&*(),.?":{}|<>]/.test(password)) score += 1;
  else suggestions.push('Tambahkan karakter khusus');

  const isValid = score >= 3; // Minimum 3 dari 5 kriteria
  return { isValid, score, suggestions };
};

/**
 * Validasi NIM format (sesuaikan dengan format NIM Anda)
 */
export const isValidNIM = (nim: string): boolean => {
  // Contoh: NIM dengan 10-12 digit angka
  const nimRegex = /^\d{10,12}$/;
  return nimRegex.test(nim);
};

/**
 * Validasi nomor telepon Indonesia
 */
export const isValidPhoneNumber = (phone: string): boolean => {
  const phoneRegex = /^(\+62|62|0)[2-9][0-9]{7,11}$/;
  return phoneRegex.test(phone.replace(/\s+/g, ''));
};

/**
 * Validasi tanggal
 */
export const isValidDate = (date: string): boolean => {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) return false;
  
  const d = new Date(date);
  return d instanceof Date && !isNaN(d.getTime());
};

/**
 * Validasi usia minimal
 */
export const isAboveMinAge = (birthDate: string, minAge: number): boolean => {
  const today = new Date();
  const birth = new Date(birthDate);
  const age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    return age - 1 >= minAge;
  }
  return age >= minAge;
};

/**
 * Fungsi validasi utama untuk form
 */
export const validateForm = async (
  formData: Record<string, any>,
  schema: ValidationSchema
): Promise<ValidationResult> => {
  const errors: Record<string, string> = {};

  for (const [fieldName, rules] of Object.entries(schema)) {
    const value = formData[fieldName];
    const fieldRules = Array.isArray(rules) ? rules : [rules];

    for (const rule of fieldRules) {
      let errorMessage: string | null = null;

      // Required validation
      if (rule.required && isEmpty(value)) {
        errorMessage = rule.message || `${fieldName} wajib diisi`;
      }

      // Min length validation
      if (!errorMessage && rule.minLength && value && value.length < rule.minLength) {
        errorMessage = rule.message || `${fieldName} minimal ${rule.minLength} karakter`;
      }

      // Max length validation
      if (!errorMessage && rule.maxLength && value && value.length > rule.maxLength) {
        errorMessage = rule.message || `${fieldName} maksimal ${rule.maxLength} karakter`;
      }

      // Pattern validation
      if (!errorMessage && rule.pattern && value && !rule.pattern.test(value)) {
        errorMessage = rule.message || `${fieldName} tidak valid`;
      }

      // Custom validation (support sync or async)
      if (!errorMessage && rule.custom) {
        try {
          const customResult = rule.custom(value, fieldName, formData);
          let resolved: string | null = null;
          if (customResult && typeof (customResult as any).then === 'function') {
            resolved = await (customResult as Promise<string | null>);
          } else {
            resolved = customResult as string | null;
          }
          if (resolved) {
            errorMessage = resolved;
          }
        } catch (err) {
          console.warn('Custom validator error', err);
        }
      }

      if (errorMessage) {
        errors[fieldName] = errorMessage;
        break; // Hanya tampilkan error pertama untuk field ini
      }
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
};

/**
 * Schema khusus untuk change password
 */
export const changePasswordSchema: ValidationSchema = {
  oldPassword: {
    required: true,
    message: 'Password lama wajib diisi',
  },
  password: [
    {
      required: true,
      message: 'Password baru wajib diisi',
    },
    {
      minLength: 8,
      message: 'Password minimal 8 karakter',
    },
    {
      custom: (value, fieldName, formData) => {
        if (formData && value === formData.oldPassword) {
          return 'Password baru tidak boleh sama dengan password lama';
        }
        return null;
      },
    },
    {
      custom: async (value, fieldName, formData) => {
        // Contoh validasi custom async (misal cek apakah password sama dengan NIM)
        try {
          // Simulasi async check
          // Anda bisa mengganti dengan logika async yang sesungguhnya
          if (value && formData?.userNim && value === formData.userNim) {
            return 'Password tidak boleh sama dengan NIM';
          }
        } catch (error) {
          console.warn('Async validation error:', error);
        }
        return null;
      },
    },
  ],
  passwordConfirm: [
    {
      required: true,
      message: 'Konfirmasi password wajib diisi',
    },
    {
      custom: (value, fieldName, formData) => {
        if (formData && value !== formData.password) {
          return 'Konfirmasi password tidak cocok';
        }
        return null;
      },
    },
  ],
};

/**
 * Schema untuk login form
 */
export const loginSchema: ValidationSchema = {
  emailOrNim: {
    required: true,
    message: 'Email atau NIM wajib diisi',
  },
  password: {
    required: true,
    message: 'Password wajib diisi',
  },
};

/**
 * Schema untuk register form
 */
export const registerSchema: ValidationSchema = {
  name: {
    required: true,
    minLength: 3,
    message: 'Nama minimal 3 karakter',
  },
  email: [
    {
      required: true,
      message: 'Email wajib diisi',
    },
    {
      custom: (value) => {
        if (!isValidEmail(value)) {
          return 'Format email tidak valid';
        }
        return null;
      },
    },
  ],
  nim: [
    {
      required: true,
      message: 'NIM wajib diisi',
    },
    {
      custom: (value) => {
        if (!isValidNIM(value)) {
          return 'Format NIM tidak valid';
        }
        return null;
      },
    },
  ],
  password: [
    {
      required: true,
      message: 'Password wajib diisi',
    },
    {
      minLength: 8,
      message: 'Password minimal 8 karakter',
    },
    {
      custom: (value) => {
        const { isValid, suggestions } = validatePasswordStrength(value);
        if (!isValid) {
          return `Password terlalu lemah. ${suggestions.slice(0, 2).join(', ')}`;
        }
        return null;
      },
    },
  ],
};

/**
 * Fungsi untuk memformat pesan error dari response API
 */
export const formatApiErrors = (apiErrors: any): Record<string, string> => {
  const errors: Record<string, string> = {};

  if (!apiErrors) return errors;

  if (typeof apiErrors === 'string') {
    errors._general = apiErrors;
  } else if (Array.isArray(apiErrors)) {
    errors._general = apiErrors.join(', ');
  } else if (typeof apiErrors === 'object') {
    for (const [field, messages] of Object.entries(apiErrors)) {
      if (Array.isArray(messages)) {
        errors[field] = messages[0];
      } else if (typeof messages === 'string') {
        errors[field] = messages;
      }
    }
  }

  return errors;
};

/**
 * Debounce function untuk validasi real-time
 */
export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) => {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  
  return (...args: Parameters<T>) => {
    if (timeout) {
      clearTimeout(timeout as any);
    }
    timeout = setTimeout(() => func(...args), wait);
  };
};

/**
 * Hook untuk validasi form (untuk digunakan di component)
 */
export const useFormValidation = (
  schema: ValidationSchema,
  initialData?: Record<string, any>
) => {
  const [formData, setFormData] = useState<Record<string, any>>(initialData || {});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const validateField = useCallback(
    (fieldName: string, value: any) => {
      const fieldSchema = schema[fieldName];
      if (!fieldSchema) return null;

      const rules = Array.isArray(fieldSchema) ? fieldSchema : [fieldSchema];
      
      for (const rule of rules) {
        let errorMessage: string | null = null;

        if (rule.required && isEmpty(value)) {
          errorMessage = rule.message || `${fieldName} wajib diisi`;
        }

        if (!errorMessage && rule.minLength && value && value.length < rule.minLength) {
          errorMessage = rule.message || `${fieldName} minimal ${rule.minLength} karakter`;
        }

        if (!errorMessage && rule.maxLength && value && value.length > rule.maxLength) {
          errorMessage = rule.message || `${fieldName} maksimal ${rule.maxLength} karakter`;
        }

        if (!errorMessage && rule.pattern && value && !rule.pattern.test(value)) {
          errorMessage = rule.message || `${fieldName} tidak valid`;
        }

        if (!errorMessage && rule.custom) {
          try {
            const customResult = rule.custom(value, fieldName, formData);
            if (customResult && typeof (customResult as any).then === 'function') {
              // async validator -> resolve and update errors state when done
              (customResult as Promise<string | null>)
                .then((resolved) => {
                  setErrors(prev => ({ ...prev, [fieldName]: resolved || '' }));
                })
                .catch((err) => console.warn('Async validation error:', err));
            } else if (customResult) {
              errorMessage = customResult as string;
            }
          } catch (err) {
            console.warn('Validation custom rule error', err);
          }
        }

        if (errorMessage) {
          return errorMessage;
        }
      }

      return null;
    },
    [schema, formData]
  );

  const handleChange = useCallback((fieldName: string, value: any) => {
    setFormData(prev => ({ ...prev, [fieldName]: value }));
    
    // Validasi real-time setelah field diubah
    const error = validateField(fieldName, value);
    setErrors(prev => ({
      ...prev,
      [fieldName]: error || '',
    }));
  }, [validateField]);

  const handleBlur = useCallback((fieldName: string) => {
    setTouched(prev => ({ ...prev, [fieldName]: true }));
    
    // Validasi saat field kehilangan fokus
    const error = validateField(fieldName, formData[fieldName]);
    setErrors(prev => ({
      ...prev,
      [fieldName]: error || '',
    }));
  }, [validateField, formData]);

  const validateAll = useCallback(async (): Promise<ValidationResult> => {
    const result = await validateForm(formData, schema);
    setErrors(result.errors);
    setTouched(
      Object.keys(schema).reduce((acc, key) => ({ ...acc, [key]: true }), {})
    );
    return result;
  }, [formData, schema]);

  const resetForm = useCallback((newData?: Record<string, any>) => {
    setFormData(newData || {});
    setErrors({});
    setTouched({});
  }, []);

  return {
    formData,
    errors,
    touched,
    handleChange,
    handleBlur,
    validateAll,
    resetForm,
    setFormData,
    setErrors,
    setTouched,
  };
};

import { useState, useCallback } from 'react';

// Import hooks placed at top for clarity
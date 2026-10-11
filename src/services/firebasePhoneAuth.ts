import { getAuth, signInWithPhoneNumber, signOut } from '@react-native-firebase/auth';

/**
 * Xác minh SĐT bằng Firebase Phone Auth: Firebase gửi SMS và kiểm mã, app chỉ lấy
 * Firebase ID token để gửi cho iam-service (backend tự kiểm token, lấy SĐT từ đó).
 * Phiên Firebase bị huỷ ngay sau khi lấy token — app vẫn dùng JWT của iam-service.
 */

export type PhoneConfirmation = Awaited<ReturnType<typeof signInWithPhoneNumber>>;

/** Lỗi đã dịch sang tiếng Việt, hiển thị thẳng cho người dùng. */
export class PhoneAuthError extends Error {}

const ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'Số điện thoại không hợp lệ.',
  'auth/invalid-verification-code': 'Mã xác thực không đúng.',
  'auth/session-expired': 'Mã xác thực đã hết hạn, vui lòng gửi lại mã.',
  'auth/code-expired': 'Mã xác thực đã hết hạn, vui lòng gửi lại mã.',
  'auth/too-many-requests': 'Bạn đã yêu cầu quá nhiều lần, vui lòng thử lại sau.',
  'auth/quota-exceeded': 'Hệ thống đã hết hạn mức gửi SMS hôm nay, vui lòng thử lại sau.',
  'auth/app-not-authorized': 'Ứng dụng chưa được cấp quyền Firebase (kiểm tra SHA-1/SHA-256).',
  'auth/operation-not-allowed': 'Firebase chưa bật đăng nhập bằng số điện thoại.',
  'auth/network-request-failed': 'Không có kết nối mạng, vui lòng thử lại.',
  'auth/invalid-app-credential': 'Firebase không xác minh được ứng dụng (kiểm tra SHA-256 và Play Integrity API).',
  'auth/missing-client-identifier': 'Firebase không xác minh được ứng dụng (kiểm tra SHA-256 và Play Integrity API).',
  'auth/captcha-check-failed': 'Xác minh reCAPTCHA thất bại, vui lòng thử lại.',
};

const toPhoneAuthError = (error: unknown) => {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  console.warn('[firebase phone auth]', code, message);
  if (code === 'auth/operation-not-allowed' && message?.includes('region')) {
    return new PhoneAuthError('Firebase chưa cho phép gửi SMS tới Việt Nam (SMS region policy).');
  }
  const friendly = code && ERROR_MESSAGES[code];
  // Mã lạ: kèm mã lỗi để còn tra nguyên nhân.
  return new PhoneAuthError(friendly || `Không thể xác minh số điện thoại, vui lòng thử lại.${code ? ` (${code})` : ''}`);
};

/** 0912345678 -> +84912345678 (Firebase cần định dạng E.164). */
export const toE164 = (phone: string) => {
  const trimmed = phone.replace(/[\s.-]/g, '');
  if (trimmed.startsWith('+')) return trimmed;
  if (trimmed.startsWith('0')) return `+84${trimmed.slice(1)}`;
  if (trimmed.startsWith('84')) return `+${trimmed}`;
  return trimmed;
};

/** Gửi mã SMS tới số điện thoại. Giữ lại kết quả để gọi confirmPhoneCode. */
export const sendPhoneCode = async (phone: string): Promise<PhoneConfirmation> => {
  const auth = getAuth();
  await signOut(auth).catch(() => undefined);
  try {
    return await signInWithPhoneNumber(auth, toE164(phone));
  } catch (error) {
    throw toPhoneAuthError(error);
  }
};

/** Kiểm mã người dùng nhập, trả về Firebase ID token để gửi cho iam-service. */
export const confirmPhoneCode = async (confirmation: PhoneConfirmation | null, code: string): Promise<string> => {
  if (!confirmation) {
    throw new PhoneAuthError('Vui lòng gửi mã xác thực trước.');
  }
  const auth = getAuth();
  try {
    // Android có thể tự đọc SMS và đăng nhập sẵn (auto-verify) trước khi người dùng nhập mã.
    const credential = await confirmation.confirm(code).catch((error: unknown) => {
      if (auth.currentUser?.phoneNumber) return null;
      throw error;
    });
    const user = credential?.user ?? auth.currentUser;
    if (!user) {
      throw new PhoneAuthError('Mã xác thực không đúng.');
    }
    return await user.getIdToken();
  } catch (error) {
    throw error instanceof PhoneAuthError ? error : toPhoneAuthError(error);
  } finally {
    await signOut(auth).catch(() => undefined);
  }
};

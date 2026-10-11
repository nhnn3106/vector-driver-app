import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

import { authApi } from '../api/authApi';

interface PhoneVerificationStatus {
  phoneNumber: string | null;
  /** null khi chưa tải được (lỗi mạng) — khi đó không hiện cảnh báo. */
  phoneVerified: boolean | null;
}

/** Trạng thái xác minh SĐT của tài khoản, tải lại mỗi khi màn được focus. */
export const usePhoneVerificationStatus = () => {
  const [status, setStatus] = useState<PhoneVerificationStatus>({ phoneNumber: null, phoneVerified: null });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      authApi
        .getMyAccount()
        .then((account) => {
          if (cancelled) return;
          setStatus({
            phoneNumber: account.phoneNumber ?? null,
            phoneVerified: account.phoneVerified ?? null,
          });
        })
        .catch((error) => console.warn('[usePhoneVerificationStatus] Could not load account:', error));
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return status;
};

import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PressableScale } from '../../components/motion/PressableScale';
import {
  CLAIM_SOURCE_LABEL,
  CLAIM_STATUS_LABEL,
  DriverClaim,
  SANCTION_LABEL,
  canExplain,
  claimApi,
  claimTone,
} from '../../api/claimApi';

const vnd = (value: number | null | undefined) => `${Number(value ?? 0).toLocaleString('vi-VN')}đ`;
const time = (value: string | null | undefined) => (value ? new Date(value).toLocaleString('vi-VN') : '');
const MAX_LENGTH = 2000;

/**
 * Chi tiết hồ sơ khiếu nại và form giải trình (PLAN_BaoThieuKien.md mục 7: tài
 * xế được báo và phản hồi). Hồ sơ đang "cần bổ sung" thì gửi giải trình sẽ đưa
 * hồ sơ về lại admin xét.
 */
export const ClaimDetailScreen = ({ navigation, route }: any) => {
  const claimId: string | undefined = route?.params?.claimId;
  const [claim, setClaim] = useState<DriverClaim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  // Câu hỏi gần nhất của admin (sự kiện chuyển sang NEED_INFO) để tài xế biết cần giải trình gì.
  const infoRequest = claim?.status === 'NEED_INFO'
    ? [...(claim.events ?? [])].reverse().find((e) => e.toStatus === 'NEED_INFO')
    : undefined;
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    if (!claimId) {
      setError('Không tìm thấy hồ sơ.');
      return;
    }
    try {
      setClaim(await claimApi.get(claimId));
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không tải được hồ sơ.');
    }
  }, [claimId]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (!claim || !note.trim()) return;
    setSending(true);
    setSendError(null);
    try {
      setClaim(await claimApi.explain(claim.id, note.trim()));
      setNote('');
      setSent(true);
    } catch (e: any) {
      setSendError(e?.response?.data?.message || 'Gửi giải trình thất bại, thử lại sau.');
    } finally {
      setSending(false);
    }
  };

  const tone = claim ? claimTone(claim.status) : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </PressableScale>
        <Text style={styles.headerTitle}>{claim?.claimCode ?? 'Hồ sơ khiếu nại'}</Text>
        <View style={{ width: 30 }} />
      </View>

      {error ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={36} color="#E11D48" />
          <Text style={styles.muted}>{error}</Text>
        </View>
      ) : !claim ? (
        <View style={styles.center}>
          <ActivityIndicator color="#2563EB" />
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.title}>Đơn {claim.orderCode}</Text>
                <View style={[styles.badge, { backgroundColor: tone!.bg }]}>
                  <Text style={[styles.badgeText, { color: tone!.fg }]}>{CLAIM_STATUS_LABEL[claim.status]}</Text>
                </View>
              </View>
              <Text style={styles.muted}>
                {CLAIM_SOURCE_LABEL[claim.source]} · {time(claim.createdAt)}
              </Text>
              {claim.status === 'NEED_INFO' && claim.dueAt && (
                <Text style={styles.warn}>Cần bổ sung trước {time(claim.dueAt)}, quá hạn hồ sơ tự đóng.</Text>
              )}
              {infoRequest?.note ? (
                <View style={styles.request}>
                  <Text style={styles.requestLabel}>Admin yêu cầu · {time(infoRequest.createdAt)}</Text>
                  <Text style={styles.body}>{infoRequest.note}</Text>
                </View>
              ) : null}
              {claim.description ? <Text style={styles.body}>{claim.description}</Text> : null}
            </View>

            <View style={styles.card}>
              <Text style={styles.section}>Kiện bị khiếu nại</Text>
              {claim.units.map((unit) => (
                <View key={unit.shipmentUnitId} style={styles.unitRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.unitCode}>{unit.unitCode}</Text>
                    {unit.itemName ? <Text style={styles.muted}>{unit.itemName}</Text> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.body}>{vnd(unit.declaredValue)}</Text>
                    {unit.escrowStillHeld && <Text style={styles.held}>Ký quỹ đang giữ</Text>}
                  </View>
                </View>
              ))}
            </View>

            {claim.decisionNote && (
              <View style={[styles.card, { borderColor: tone!.fg }]}>
                <Text style={styles.section}>Kết luận</Text>
                <Text style={styles.body}>{claim.decisionNote}</Text>
                {claim.status === 'APPROVED' && (
                  <>
                    <Text style={styles.body}>
                      Trừ ví: {vnd(claim.approvedAmount)} tiền hàng + {vnd(claim.fareRefundAmount)} cước
                    </Text>
                    {claim.driverSanction && claim.driverSanction !== 'NONE' && (
                      <Text style={styles.warn}>
                        Xử lý: {SANCTION_LABEL[claim.driverSanction] ?? claim.driverSanction}
                        {claim.sanctionStatus === 'PENDING' ? ' (áp dụng khi bạn xong chuyến đang chạy)' : ''}
                      </Text>
                    )}
                  </>
                )}
              </View>
            )}

            {claim.driverExplanation && (
              <View style={styles.card}>
                <Text style={styles.section}>Giải trình đã gửi</Text>
                <Text style={styles.body}>{claim.driverExplanation}</Text>
                <Text style={styles.muted}>{time(claim.driverExplainedAt)}</Text>
              </View>
            )}

            {canExplain(claim) && (
              <View style={styles.card}>
                <Text style={styles.section}>{claim.driverExplanation ? 'Bổ sung giải trình' : 'Gửi giải trình'}</Text>
                <Text style={styles.muted}>
                  Kể lại lúc lấy và giao hàng: số kiện đã nhận, ai ký nhận, ảnh đã chụp. Admin đọc cùng ảnh lấy/giao để kết luận.
                </Text>
                <TextInput
                  style={styles.input}
                  multiline
                  maxLength={MAX_LENGTH}
                  value={note}
                  onChangeText={(text) => {
                    setNote(text);
                    setSent(false);
                  }}
                  placeholder="Nội dung giải trình"
                  placeholderTextColor="#94A3B8"
                />
                <Text style={styles.counter}>
                  {note.length}/{MAX_LENGTH}
                </Text>
                {sendError && <Text style={styles.errorText}>{sendError}</Text>}
                {sent && <Text style={styles.ok}>Đã gửi giải trình cho admin.</Text>}
                <PressableScale
                  style={[styles.button, (!note.trim() || sending) && styles.buttonDisabled]}
                  disabled={!note.trim() || sending}
                  onPress={submit}
                >
                  {sending ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.buttonText}>Gửi giải trình</Text>
                  )}
                </PressableScale>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  content: { padding: 16, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  section: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  muted: { fontSize: 12, color: '#64748B' },
  body: { fontSize: 14, lineHeight: 20, color: '#334155' },
  warn: { fontSize: 13, fontWeight: '700', color: '#B45309' },
  held: { fontSize: 11, color: '#B45309', fontWeight: '700' },
  unitRow: { flexDirection: 'row', paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  unitCode: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  input: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
    textAlignVertical: 'top',
    marginTop: 6,
  },
  counter: { alignSelf: 'flex-end', fontSize: 11, color: '#94A3B8' },
  errorText: { fontSize: 13, color: '#B91C1C' },
  ok: { fontSize: 13, color: '#15803D', fontWeight: '700' },
  button: {
    marginTop: 4,
    backgroundColor: '#2563EB',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonDisabled: { backgroundColor: '#94A3B8' },
  buttonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  request: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    gap: 4,
  },
  requestLabel: { fontSize: 12, fontWeight: '700', color: '#C2410C' },
});

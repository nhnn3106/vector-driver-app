import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { useAuthStore } from '../../store/useAuthStore';
import { OutboxRecord, useOutboxStore } from '../../outbox/outboxStore';
import { useTaskStore } from '../../store/useTaskStore';

type Filter = 'Pending' | 'Failed' | 'Synced';

const FILTER_STATES: Record<Filter, OutboxRecord['state'][]> = {
  Pending: ['PENDING', 'PROCESSING', 'RETRY_WAIT'],
  Failed: ['FAILED', 'NEEDS_USER_ACTION'],
  Synced: ['SYNCED'],
};

function formatTime(value?: number): string {
  return value ? new Date(value).toLocaleString('vi-VN') : '—';
}

function Row({ label, value, copy }: { label: string; value?: string | number; copy?: boolean }) {
  const content = value == null || value === '' ? '—' : String(value);
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <PressableScale disabled={!copy || content === '—'} onPress={() => void Clipboard.setStringAsync(content)}>
        <Text selectable style={[styles.detailValue, copy && styles.copyValue]}>{content}{copy && content !== '—' ? '  ·  Copy' : ''}</Text>
      </PressableScale>
    </View>
  );
}

/** Registered only in __DEV__; it reads the production outbox, never a fixture. */
export function OutboxSyncLabScreen({ navigation }: any) {
  const driver = useAuthStore((state) => state.driver);
  const records = useOutboxStore((state) => state.records);
  const online = useOutboxStore((state) => state.online);
  const processing = useOutboxStore((state) => state.processing);
  const paused = useOutboxStore((state) => state.paused);
  const currentStop = useTaskStore((state) => state.currentStop);
  const [filter, setFilter] = useState<Filter>('Pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const mine = useMemo(() => records.filter((record) =>
    record.userId === driver?.userId && record.driverId === driver?.id), [records, driver?.userId, driver?.id]);
  const selected = mine.find((record) => record.id === selectedId);
  const list = mine.filter((record) => FILTER_STATES[filter].includes(record.state))
    .sort((a, b) => b.createdAt - a.createdAt);
  const pending = mine.filter((record) => FILTER_STATES.Pending.includes(record.state)).length;
  const failed = mine.filter((record) => FILTER_STATES.Failed.includes(record.state)).length;

  const retry = (id?: string) => {
    void useOutboxStore.getState().sync(id).catch((error) =>
      Alert.alert('Không thể đồng bộ', error instanceof Error ? error.message : String(error)));
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <PressableScale onPress={() => selected ? setSelectedId(null) : navigation.goBack()}><Text style={styles.link}>‹ Quay lại</Text></PressableScale>
        <Text style={styles.title}>Outbox Sync Lab</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summary}>
          <Text style={styles.network}>{online === null ? '● Đang kiểm tra mạng' : online ? '● Online' : '● Offline'}</Text>
          <Text style={styles.subtle}>{pending} đang chờ · {failed} lỗi{processing ? ' · đang xử lý' : ''}{paused ? ' · tạm dừng' : ''}</Text>
          <Text style={styles.subtle}>User {driver?.userId || '—'} · Driver {driver?.id || '—'}</Text>
        </View>
        <View style={styles.controls}>
          <PressableScale onPress={() => void useOutboxStore.getState().refreshNetwork()}><Text style={styles.link}>Refresh</Text></PressableScale>
          <PressableScale onPress={() => retry()}><Text style={styles.link}>Retry now</Text></PressableScale>
          <PressableScale onPress={() => useOutboxStore.getState().pause(!paused)}><Text style={styles.link}>{paused ? 'Resume' : 'Pause'} auto-sync</Text></PressableScale>
        </View>
        {currentStop?.status === 'PENDING' && (
          <PressableScale
            style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: '#E2E8F0' }}
            onPress={() => Alert.alert(
              'Tạo status thật?',
              'Queue IN_PROGRESS cho stop hiện tại. Khi online, thao tác này sẽ gọi server thật.',
              [
                { text: 'Hủy', style: 'cancel' },
                { text: 'Queue', onPress: () => void useOutboxStore.getState().enqueueStatus(currentStop, 'IN_PROGRESS', 'QA outbox status test') },
              ],
            )}
          >
            <Text style={styles.link}>QA action · Queue IN_PROGRESS for current stop</Text>
          </PressableScale>
        )}

        {selected ? (
          <View style={styles.details}>
            <Text style={styles.section}>Operation</Text>
            <Text style={styles.operation}>{selected.operationType} · {selected.targetStatus}</Text>
            <Row label="State" value={selected.state} />
            <Row label="Outbox ID" value={selected.id} copy />
            <Row label="Idempotency Key" value={selected.idempotencyKey} copy />
            <Row label="User" value={selected.userId} />
            <Row label="Driver" value={selected.driverId} />
            <Row label="Manifest" value={selected.manifestId} />
            <Row label="Stop" value={selected.stopId} />
            <Row label="Created" value={formatTime(selected.createdAt)} />
            <Row label="Attempts" value={selected.attemptCount} />
            <Row label="Last attempt" value={formatTime(selected.lastAttemptAt)} />
            <Row label="Next retry" value={formatTime(selected.nextRetryAt)} />
            <Row label="Local photo" value={selected.evidenceLocalUri} />
            <Row label="Uploaded URL" value={selected.uploadedEvidenceUrl} />
            <Row label="HTTP status" value={selected.lastHttpStatus} />
            <Row label="Last error" value={selected.lastError} />
            <Row label="Server response" value={selected.lastServerResponse} />
            {selected.state !== 'SYNCED' && selected.state !== 'NEEDS_USER_ACTION' && (
              <PressableScale style={styles.retryButton} onPress={() => retry(selected.id)}><Text style={styles.retryText}>Retry this item</Text></PressableScale>
            )}
          </View>
        ) : (
          <>
            <View style={styles.tabs}>
              {(['Pending', 'Failed', 'Synced'] as Filter[]).map((tab) => (
                <PressableScale key={tab} onPress={() => setFilter(tab)} style={[styles.tab, filter === tab && styles.activeTab]}>
                  <Text style={[styles.tabText, filter === tab && styles.activeTabText]}>{tab}</Text>
                </PressableScale>
              ))}
            </View>
            {list.length === 0 ? <Text style={styles.empty}>Không có item trong nhóm này.</Text> : list.map((record) => (
              <PressableScale key={record.id} style={styles.item} onPress={() => setSelectedId(record.id)}>
                <Text style={styles.operation}>{record.operationType} · {record.targetStatus}</Text>
                <Text style={styles.itemId}>Stop {record.stopId.slice(0, 12)} · Manifest {record.manifestId.slice(0, 12)}</Text>
                <Text style={styles.subtle}>{record.state} · upload {record.uploadedEvidenceUrl ? 'đã xong' : record.evidenceLocalUri ? 'chưa xong' : 'không có POD'}</Text>
                <Text style={styles.subtle}>Attempt {record.attemptCount} · retry {formatTime(record.nextRetryAt)}</Text>
                {!!record.lastError && <Text style={styles.error} numberOfLines={2}>{record.lastError}</Text>}
              </PressableScale>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF' },
  title: { color: '#0F172A', fontSize: 18, fontWeight: '700', marginTop: 5 },
  content: { padding: 16, paddingBottom: 40 },
  summary: { paddingBottom: 15, borderBottomWidth: 1, borderColor: '#E2E8F0' },
  network: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  subtle: { color: '#64748B', fontSize: 12, marginTop: 4 },
  controls: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 16 },
  link: { color: '#2563EB', fontSize: 13, fontWeight: '700' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#CBD5E1', marginTop: 4 },
  tab: { paddingHorizontal: 15, paddingVertical: 10 },
  activeTab: { borderBottomWidth: 2, borderColor: '#2563EB' },
  tabText: { color: '#64748B', fontSize: 13 },
  activeTabText: { color: '#0F172A', fontWeight: '700' },
  item: { backgroundColor: '#FFFFFF', paddingVertical: 14, borderBottomWidth: 1, borderColor: '#E2E8F0' },
  itemId: { color: '#334155', fontSize: 12, marginTop: 3 },
  operation: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  error: { color: '#B91C1C', fontSize: 12, marginTop: 5 },
  empty: { color: '#64748B', fontSize: 13, paddingVertical: 24 },
  details: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 14 },
  section: { color: '#64748B', fontSize: 12, fontWeight: '700', marginBottom: 4 },
  detailRow: { paddingVertical: 9, borderBottomWidth: 1, borderColor: '#F1F5F9' },
  detailLabel: { color: '#64748B', fontSize: 11, marginBottom: 3 },
  detailValue: { color: '#0F172A', fontSize: 13 },
  copyValue: { color: '#2563EB' },
  retryButton: { backgroundColor: '#2563EB', padding: 12, alignItems: 'center', marginTop: 18, borderRadius: 8 },
  retryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});

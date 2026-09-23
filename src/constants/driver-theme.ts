export const DriverColors = {
  primary: '#2563EB',
  success: '#00D26A',
  background: '#FFFFFF',
  surface: '#F8FAFC',
  border: '#E2E8F0',
  heading: '#0F172A',
  body: '#475569',
  muted: '#94A3B8',
} as const;

export const DriverRadii = {
  small: 12,
  medium: 18,
  large: 24,
  pill: 999,
} as const;

export const DriverShadow = {
  shadowColor: DriverColors.heading,
  shadowOpacity: 0.08,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 8 },
  elevation: 3,
} as const;

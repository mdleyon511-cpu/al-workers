import type { SupabaseClient } from '@supabase/supabase-js';

export type PaymentMethod = 'usdt_bep20' | 'bkash' | 'nagad';

export type PaymentConfig = {
  usdtBdtRate: number;
  bkashNumber: string;
  nagadNumber: string;
  bkashEnabled: boolean;
  nagadEnabled: boolean;
};

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  usdtBdtRate: 122,
  bkashNumber: '',
  nagadNumber: '',
  bkashEnabled: false,
  nagadEnabled: false
};

const PAYMENT_SETTING_KEYS = [
  'usdt_bdt_rate',
  'bkash_number',
  'nagad_number',
  'bkash_enabled',
  'nagad_enabled'
];

export async function loadPaymentConfig(supabase: SupabaseClient): Promise<PaymentConfig> {
  try {
    const { data, error } = await supabase
      .from('settings')
      .select('key, value')
      .in('key', PAYMENT_SETTING_KEYS);

    if (error) {
      console.error('[payments] config load failed:', error.message);
      return DEFAULT_PAYMENT_CONFIG;
    }

    const values = new Map<string, string>();
    (data || []).forEach((row) => values.set(String(row.key), String(row.value ?? '')));

    const parsedRate = Number(values.get('usdt_bdt_rate') || DEFAULT_PAYMENT_CONFIG.usdtBdtRate);
    return {
      usdtBdtRate: Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : DEFAULT_PAYMENT_CONFIG.usdtBdtRate,
      bkashNumber: values.get('bkash_number') || '',
      nagadNumber: values.get('nagad_number') || '',
      bkashEnabled: values.get('bkash_enabled') === 'true',
      nagadEnabled: values.get('nagad_enabled') === 'true'
    };
  } catch (error) {
    console.error('[payments] config load failed:', error);
    return DEFAULT_PAYMENT_CONFIG;
  }
}

import { TransactionFormConfig } from '@/types';

export const DEFAULT_STRAVA_TRANSACTION_FORM: TransactionFormConfig = {
  required: true,
  fields: [
    {
      id: 'q-keychain-name',
      label: 'Nama yang mau dicetak di Keychain',
      type: 'short_text',
      placeholder: 'Contoh: MATIAS AUSTIN',
    },
    {
      id: 'q-event-name',
      label: 'Nama Event',
      type: 'short_text',
      placeholder: 'Contoh: Jakarta Marathon 2026 / BDG Ultra',
    },
    {
      id: 'q-strava-link',
      label: 'Strava Link',
      type: 'short_text',
      placeholder: 'https://www.strava.com/activities/...',
    },
    {
      id: 'q-pace-eg',
      label: 'Pace/EG',
      type: 'dropdown',
      options: ['Pace', 'EG'],
    },
    {
      id: 'q-address',
      label: 'Address',
      type: 'short_text',
      placeholder: 'Alamat lengkap pengiriman',
    },
    {
      id: 'q-email',
      label: 'Email',
      type: 'short_text',
      placeholder: 'nama@email.com',
    },
    {
      id: 'q-whatsapp',
      label: 'Whatsapp',
      type: 'short_text',
      placeholder: '08xxxxxxxxxx',
    },
    {
      id: 'q-route-color',
      label: 'Warna Route',
      type: 'multiple_choice',
      options: ['Orange', 'Biru'],
    },
  ],
};

export function resolveTransactionFormConfig(
  cfg?: TransactionFormConfig | null
): TransactionFormConfig {
  if (!cfg || !Array.isArray(cfg.fields) || cfg.fields.length === 0) {
    return {
      required: cfg?.required ?? DEFAULT_STRAVA_TRANSACTION_FORM.required,
      fields: DEFAULT_STRAVA_TRANSACTION_FORM.fields.map((f) => ({
        ...f,
        options: f.options ? [...f.options] : undefined,
      })),
    };
  }
  const hasEventField = cfg.fields.some((f) =>
    String(f.label || '').toLowerCase().includes('event')
  );
  if (!hasEventField) {
    const nextFields: TransactionFormConfig['fields'] = cfg.fields.map((f) => ({
      ...f,
      options: f.options ? [...f.options] : undefined,
    }));
    const insertIdx = nextFields.findIndex((f) =>
      String(f.label || '').toLowerCase().includes('keychain')
    );
    const eventField = {
      id: 'q-event-name',
      label: 'Nama Event',
      type: 'short_text' as const,
      placeholder: 'Contoh: Jakarta Marathon 2026 / BDG Ultra',
    };
    if (insertIdx >= 0) {
      nextFields.splice(insertIdx + 1, 0, eventField);
    } else {
      nextFields.unshift(eventField);
    }
    return {
      ...cfg,
      fields: nextFields,
    };
  }
  return cfg;
}

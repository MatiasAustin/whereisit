'use client';

import React from 'react';
import {
  TransactionFormConfig,
  TransactionFormField,
  TransactionFormFieldType,
} from '@/types';
import { DEFAULT_STRAVA_TRANSACTION_FORM } from '@/lib/transactionFormDefaults';
import { Plus, Trash2, XCircle, RotateCcw, ClipboardList } from 'lucide-react';

interface TransactionFormBuilderProps {
  value: TransactionFormConfig;
  onChange: (next: TransactionFormConfig) => void;
}

const FIELD_TYPES: { value: TransactionFormFieldType; label: string }[] = [
  { value: 'short_text', label: 'Short Text' },
  { value: 'long_text', label: 'Long Text' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'multiple_choice', label: 'Multiple Choice' },
];

export default function TransactionFormBuilder({
  value,
  onChange,
}: TransactionFormBuilderProps) {
  const fields = value.fields || [];

  const updateField = (id: string, patch: Partial<TransactionFormField>) => {
    onChange({
      ...value,
      fields: fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  };

  const handleTypeChange = (field: TransactionFormField, nextType: TransactionFormFieldType) => {
    const needsOptions = nextType === 'dropdown' || nextType === 'multiple_choice';
    updateField(field.id, {
      type: nextType,
      options: needsOptions
        ? field.options && field.options.length > 0
          ? field.options
          : ['Option 1', 'Option 2']
        : undefined,
    });
  };

  const addQuestion = () => {
    const newField: TransactionFormField = {
      id: `q-${Date.now()}`,
      label: `Pertanyaan ${fields.length + 1}`,
      type: 'short_text',
      placeholder: '',
    };
    onChange({
      ...value,
      fields: [...fields, newField],
    });
  };

  const removeQuestion = (id: string) => {
    onChange({
      ...value,
      fields: fields.filter((f) => f.id !== id),
    });
  };

  const addOption = (field: TransactionFormField) => {
    const current = field.options || [];
    updateField(field.id, {
      options: [...current, `Option ${current.length + 1}`],
    });
  };

  const updateOption = (field: TransactionFormField, idx: number, text: string) => {
    const current = [...(field.options || [])];
    current[idx] = text;
    updateField(field.id, { options: current });
  };

  const removeOption = (field: TransactionFormField, idx: number) => {
    const current = (field.options || []).filter((_, i) => i !== idx);
    updateField(field.id, { options: current });
  };

  const resetToDefault = () => {
    if (!window.confirm('Reset Transaction Form ke 7 pertanyaan standar Keychain Strava?')) {
      return;
    }
    onChange({
      required: DEFAULT_STRAVA_TRANSACTION_FORM.required,
      fields: DEFAULT_STRAVA_TRANSACTION_FORM.fields.map((f) => ({
        ...f,
        options: f.options ? [...f.options] : undefined,
      })),
    });
  };

  return (
    <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F0EBE3]">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#EDF3F7] text-[#5C7489] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#14191F]">
              3. Transaction Form — Keychain Strava ({fields.length} Pertanyaan)
            </h2>
            <p className="text-xs text-[#556473] mt-0.5">
              Form kustomisasi yang wajib diisi pembeli saat checkout Keychain Strava. Klik &ldquo;Simpan Perubahan&rdquo; di atas setelah mengedit.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={resetToDefault}
          className="h-9 px-3.5 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#556473] hover:bg-[#FAF8F5] inline-flex items-center gap-1.5 self-start sm:self-center shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Default</span>
        </button>
      </div>

      {/* Question Cards */}
      <div className="space-y-5">
        {fields.map((field, idx) => {
          const hasOptions = field.type === 'dropdown' || field.type === 'multiple_choice';
          return (
            <div
              key={field.id}
              className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D7] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#14191F]">
                  Question {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removeQuestion(field.id)}
                  className="p-1.5 rounded-lg text-[#7A8B99] hover:text-red-600 hover:bg-red-50 transition-colors"
                  title="Hapus pertanyaan"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="text"
                  value={field.label}
                  onChange={(e) => updateField(field.id, { label: e.target.value })}
                  placeholder="Tulis pertanyaan..."
                  className="sm:col-span-8 h-11 px-4 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm font-medium text-[#14191F] focus:outline-none focus:border-[#5C7489]"
                />
                <select
                  value={field.type}
                  onChange={(e) =>
                    handleTypeChange(field, e.target.value as TransactionFormFieldType)
                  }
                  className="sm:col-span-4 h-11 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-xs sm:text-sm font-medium text-[#14191F] focus:outline-none focus:border-[#5C7489]"
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Options editor for Dropdown / Multiple Choice */}
              {hasOptions && (
                <div className="pl-2 pt-1 space-y-2.5">
                  {(field.options || []).map((opt, optIdx) => (
                    <div key={optIdx} className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => removeOption(field, optIdx)}
                        className="text-[#8E9FAA] hover:text-red-500 transition-colors shrink-0"
                        title="Hapus opsi"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                      <div className="flex-1">
                        <span className="block text-[10px] font-semibold text-[#7A8B99] mb-0.5">
                          Option {optIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => updateOption(field, optIdx, e.target.value)}
                          placeholder={`Option ${optIdx + 1}`}
                          className="w-full pb-1.5 bg-transparent border-b border-[#DDD5C7] focus:border-[#5C7489] text-xs sm:text-sm text-[#14191F] focus:outline-none"
                        />
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => addOption(field)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C7489] hover:text-[#14191F] pt-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Option</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Question Button */}
      <button
        type="button"
        onClick={addQuestion}
        className="w-full h-11 rounded-2xl border border-[#8BA1B4] bg-[#FAF8F5] hover:bg-[#EDF3F7] text-[#3E5161] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
      >
        <span>Add Question</span>
        <Plus className="w-4 h-4" />
      </button>

      {/* Required Toggle */}
      <div className="pt-3 border-t border-[#F0EBE3] flex items-center justify-between gap-3">
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <button
            type="button"
            role="switch"
            aria-checked={value.required}
            onClick={() => onChange({ ...value, required: !value.required })}
            className={`relative w-11 h-6 rounded-full transition-colors ${
              value.required ? 'bg-[#5C7489]' : 'bg-[#DDD5C7]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                value.required ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <span className="text-xs sm:text-sm font-semibold text-[#14191F]">
            Transaction Form Must Be Filled
          </span>
        </label>
        <span className="text-[11px] text-[#7A8B99]">
          {value.required ? 'Wajib diisi pembeli' : 'Opsional'}
        </span>
      </div>
    </div>
  );
}

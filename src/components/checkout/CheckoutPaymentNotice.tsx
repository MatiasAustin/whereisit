'use client';

import React, { useEffect, useState } from 'react';
import { Info } from 'lucide-react';

interface NoticeData {
  active: boolean;
  title: string;
  text: string;
}

export default function CheckoutPaymentNotice({ className = '' }: { className?: string }) {
  const [notice, setNotice] = useState<NoticeData | null>(null);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem('whereisit_store_settings_override');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === 'object') {
            setNotice({
              active: Boolean(parsed.checkoutNoticeActive),
              title: parsed.checkoutNoticeTitle || 'Informasi Pembayaran Sementara',
              text: parsed.checkoutNoticeText || '',
            });
          }
        }
      }
    } catch {}

    fetch(`/api/settings?_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.success && d.data) {
          setNotice({
            active: Boolean(d.data.checkoutNoticeActive),
            title: d.data.checkoutNoticeTitle || 'Informasi Pembayaran Sementara',
            text: d.data.checkoutNoticeText || '',
          });
        }
      })
      .catch(() => {});
  }, []);

  if (!notice || !notice.active || !notice.text.trim()) {
    return null;
  }

  return (
    <div
      role="note"
      className={`p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 text-amber-950 flex items-start gap-3 ${className}`}
    >
      <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
        <Info className="w-4 h-4" />
      </div>
      <div className="space-y-1 min-w-0">
        {notice.title.trim() && (
          <p className="text-xs font-bold text-amber-950">{notice.title}</p>
        )}
        <p className="text-xs text-amber-900/90 leading-relaxed whitespace-pre-line">
          {notice.text}
        </p>
      </div>
    </div>
  );
}

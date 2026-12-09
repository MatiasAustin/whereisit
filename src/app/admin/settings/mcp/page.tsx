'use client';

import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Check,
  Copy,
  Eye,
  EyeOff,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '@/lib/toastContext';

// Halaman sendiri untuk token MCP, terpisah dari Settings > Database
// Supabase. Token berasal dari Supabase (store_settings id mcp_config),
// lihat /api/admin/mcp-token. Jangan pindahkan halaman ini ke area
// publik: token ini bisa membaca order dan mengubah status produksi.
export default function McpSettingsPage() {
  const { showSuccess, showError } = useToast();

  const [mcpToken, setMcpToken] = useState('');
  const [mcpTokenMasked, setMcpTokenMasked] = useState('');
  const [mcpSource, setMcpSource] = useState<'supabase' | 'vercel-env' | null>(null);
  const [mcpMessage, setMcpMessage] = useState('');
  const [mcpLoading, setMcpLoading] = useState(false);
  const [mcpShowToken, setMcpShowToken] = useState(false);
  const [mcpCopied, setMcpCopied] = useState(false);
  const [mcpCopiedEndpoint, setMcpCopiedEndpoint] = useState(false);
  const [mcpRegenerating, setMcpRegenerating] = useState(false);

  // Fetch MCP token (Supabase only, admin session required)
  const fetchMcpToken = async () => {
    setMcpLoading(true);
    try {
      const res = await fetch('/api/admin/mcp-token');
      const data = await res.json();
      if (data.success) {
        setMcpSource(data.source || null);
        setMcpToken(data.token || '');
        setMcpTokenMasked(data.tokenMasked || '');
        setMcpMessage(data.message || '');
      } else {
        showError(data.error || 'Gagal memuat token MCP');
      }
    } catch (err: any) {
      showError(err.message || 'Gagal menghubungi server');
    } finally {
      setMcpLoading(false);
    }
  };

  useEffect(() => {
    fetchMcpToken();
  }, []);

  const handleCopyMcpToken = () => {
    if (!mcpToken) return;
    navigator.clipboard.writeText(mcpToken);
    setMcpCopied(true);
    showSuccess('Token MCP berhasil disalin ke clipboard!');
    setTimeout(() => setMcpCopied(false), 2500);
  };

  const handleCopyMcpEndpoint = () => {
    const endpoint = `${window.location.origin}/api/mcp`;
    navigator.clipboard.writeText(endpoint);
    setMcpCopiedEndpoint(true);
    showSuccess('Endpoint MCP berhasil disalin ke clipboard!');
    setTimeout(() => setMcpCopiedEndpoint(false), 2500);
  };

  const handleRegenerateMcpToken = async () => {
    if (
      !confirm(
        'Buat token MCP baru? Token lama langsung tidak berlaku, dan semua koneksi yang pakai token lama harus diperbarui.'
      )
    ) {
      return;
    }
    setMcpRegenerating(true);
    try {
      const res = await fetch('/api/admin/mcp-token', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setMcpSource(data.source || null);
        setMcpToken(data.token || '');
        setMcpTokenMasked(data.tokenMasked || '');
        setMcpShowToken(true);
        showSuccess('Token MCP baru berhasil dibuat! Salin sekarang, token lama sudah tidak berlaku.');
      } else {
        showError(data.error || 'Gagal membuat token MCP baru');
      }
    } catch (err: any) {
      showError(err.message || 'Gagal membuat token MCP baru');
    } finally {
      setMcpRegenerating(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#ECE6DC]">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#5C7489]/10 text-[#5C7489]">
              <KeyRound className="w-5 h-5" />
            </span>
            <h1 className="text-2xl font-black text-[#14191F] tracking-tight">
              MCP / Integrasi
            </h1>
          </div>
          <p className="text-xs text-[#556473] mt-1.5 leading-relaxed">
            Token ini menghubungkan Muse / Figma ke order website lewat endpoint MCP.
            Simpan baik-baik dan jangan dibagikan di chat atau grup: token ini bisa membaca
            order dan mengubah status produksi.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchMcpToken}
            disabled={mcpLoading}
            className="px-3.5 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${mcpLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Token</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#ECE6DC] shadow-xs space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#ECE6DC]">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#5C7489]" />
            <h2 className="text-sm font-bold text-[#14191F]">Token Order (MCP)</h2>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#DDD5C7] text-[#556473]">
            Sumber: {mcpSource === 'vercel-env' ? 'Vercel ENV' : mcpSource === 'supabase' ? 'Supabase' : 'Memuat...'}
          </span>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#44505C] mb-1.5">Endpoint MCP</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value="/api/mcp"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopyMcpEndpoint}
              className="px-3.5 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors flex items-center gap-1.5"
            >
              {mcpCopiedEndpoint ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{mcpCopiedEndpoint ? 'Tersalin!' : 'Salin'}</span>
            </button>
          </div>
          <p className="text-[11px] text-[#7A8B99] mt-1">
            Server: whereisit-orders-mcp. Tool: list_design_orders, get_order_design_brief,
            update_order_production_status, get_studio_summary.
          </p>
        </div>

        {mcpSource === 'vercel-env' ? (
          <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            {mcpMessage ||
              'Token MCP berasal dari env Vercel WHEREISIT_MCP_TOKEN. Token Supabase diabaikan server selama env ini ada. Ubah token di Vercel, bukan dari halaman ini.'}
          </div>
        ) : (
          <div>
            <label className="block text-xs font-bold text-[#44505C] mb-1.5">Token MCP (Supabase)</label>
            <div className="flex items-center gap-2">
              <input
                type={mcpShowToken ? 'text' : 'password'}
                readOnly
                value={mcpLoading ? 'Memuat token...' : mcpShowToken ? mcpToken : mcpTokenMasked}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setMcpShowToken((prev) => !prev)}
                disabled={!mcpToken}
                className="px-3 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors disabled:opacity-50"
                aria-label={mcpShowToken ? 'Sembunyikan token' : 'Lihat token'}
              >
                {mcpShowToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleCopyMcpToken}
                disabled={!mcpToken}
                className="px-3.5 py-2.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                {mcpCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{mcpCopied ? 'Tersalin!' : 'Salin'}</span>
              </button>
            </div>
            <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] text-[#7A8B99]">
                Token disimpan di Supabase, tabel store_settings, id mcp_config.
              </p>
              <button
                type="button"
                onClick={handleRegenerateMcpToken}
                disabled={mcpRegenerating || !mcpToken}
                className="px-4 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors disabled:opacity-50 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${mcpRegenerating ? 'animate-spin' : ''}`} />
                <span>{mcpRegenerating ? 'Membuat...' : 'Buat Token Baru'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

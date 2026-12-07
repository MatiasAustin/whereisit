'use client';

import React, { useEffect, useState } from 'react';
import {
  Shield,
  UserPlus,
  KeyRound,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  Loader2,
  Power,
  Mail,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useToast } from '@/lib/toastContext';

interface TeamMemberView {
  id: string;
  name: string;
  email: string;
  role: 'OWNER' | 'ADMIN' | 'STAFF';
  active: boolean;
  hasPassword: boolean;
  notes: string;
  lastLoginAt: string | null;
  createdAt: string;
}

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = 'WSI-';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function AdminTeamSettingsPage() {
  const { showSuccess, showError } = useToast();
  const [members, setMembers] = useState<TeamMemberView[]>([]);
  const [defaultEmail, setDefaultEmail] = useState('whereisit26@gmail.com');
  const [loading, setLoading] = useState(true);

  // Add member form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'OWNER' | 'ADMIN' | 'STAFF'>('ADMIN');
  const [password, setPassword] = useState('');
  const [notes, setNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // Reset member password modal/inline state
  const [resetTarget, setResetTarget] = useState<TeamMemberView | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');
  const [savingReset, setSavingReset] = useState(false);

  // Master password change
  const [masterPass, setMasterPass] = useState('');
  const [showMasterPass, setShowMasterPass] = useState(false);
  const [savingMaster, setSavingMaster] = useState(false);

  const [copiedKey, setCopiedKey] = useState('');

  const fetchTeam = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/team', { cache: 'no-store' });
      const json = await res.json();
      if (json.success && json.data) {
        setMembers(json.data.members || []);
        if (json.data.defaultEmail) setDefaultEmail(json.data.defaultEmail);
      }
    } catch {
      showError('Gagal memuat daftar tim admin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    showSuccess('Berhasil disalin ke clipboard!');
    setTimeout(() => setCopiedKey(''), 2000);
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdding(true);
    try {
      const res = await fetch('/api/admin/team', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, role, password, notes }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Gagal menambahkan anggota tim');
      }
      setMembers(json.data.members || []);
      showSuccess(`${name} (${email}) berhasil ditambahkan sebagai ${role}!`);
      setName('');
      setEmail('');
      setPassword('');
      setNotes('');
    } catch (err: any) {
      showError(err?.message || 'Gagal menambahkan anggota tim');
    } finally {
      setAdding(false);
    }
  };

  const handleToggleActive = async (m: TeamMemberView) => {
    try {
      const res = await fetch('/api/admin/team', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: m.id, active: !m.active }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      setMembers(json.data.members || []);
      showSuccess(`Akses ${m.name} ${!m.active ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch (err: any) {
      showError(err?.message || 'Gagal memperbarui status anggota');
    }
  };

  const handleChangeRole = async (m: TeamMemberView, nextRole: 'OWNER' | 'ADMIN' | 'STAFF') => {
    try {
      const res = await fetch('/api/admin/team', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: m.id, role: nextRole }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      setMembers(json.data.members || []);
      showSuccess(`Role ${m.name} diubah ke ${nextRole}.`);
    } catch (err: any) {
      showError(err?.message || 'Gagal mengubah role');
    }
  };

  const handleSaveMemberReset = async () => {
    if (!resetTarget || resetPassValue.trim().length < 6) {
      showError('Password baru minimal 6 karakter.');
      return;
    }
    setSavingReset(true);
    try {
      const res = await fetch('/api/admin/team', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: resetTarget.id, newPassword: resetPassValue.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      setMembers(json.data.members || []);
      showSuccess(`Password untuk ${resetTarget.email} berhasil direset!`);
      setResetTarget(null);
      setResetPassValue('');
    } catch (err: any) {
      showError(err?.message || 'Gagal reset password anggota');
    } finally {
      setSavingReset(false);
    }
  };

  const handleDeleteMember = async (m: TeamMemberView) => {
    if (!confirm(`Hapus akses admin untuk ${m.name} (${m.email})?`)) return;
    try {
      const res = await fetch(`/api/admin/team?id=${encodeURIComponent(m.id)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      setMembers(json.data.members || []);
      showSuccess(`${m.name} dihapus dari tim admin.`);
    } catch (err: any) {
      showError(err?.message || 'Gagal menghapus anggota');
    }
  };

  const handleChangeMasterPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (masterPass.trim().length < 6) {
      showError('Password baru minimal 6 karakter.');
      return;
    }
    setSavingMaster(true);
    try {
      const res = await fetch('/api/admin/team', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'change_master_password',
          newPassword: masterPass.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error);
      showSuccess('Password Master Admin berhasil diperbarui!');
      setMasterPass('');
    } catch (err: any) {
      showError(err?.message || 'Gagal mengubah password master');
    } finally {
      setSavingMaster(false);
    }
  };

  const redirectUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/admin`
      : 'https://www.whereisitofc.store/admin';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-bold">
            Team &amp; Access Control
          </span>
          <h1 className="text-2xl font-black text-[#14191F]">Tim &amp; Akses Admin</h1>
          <p className="text-xs text-[#6C7E8E] mt-0.5">
            Assign email tim agar bisa masuk dashboard pakai <strong>Login Google</strong> maupun <strong>Email &amp; Password</strong>, plus reset password kapan saja.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchTeam}
          className="px-3.5 py-2 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Add New Team Member Card */}
      <form
        onSubmit={handleAddMember}
        className="bg-white rounded-3xl border border-[#ECE6DC] p-6 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#5C7489]" />
          <h2 className="text-sm font-black text-[#14191F]">Assign Anggota Tim Jadi Admin</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[#556473] mb-1">Nama Anggota</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Raka (Produksi)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#556473] mb-1">Email (Gmail / Tim)</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@gmail.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] focus:outline-none focus:border-[#5C7489]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#556473] mb-1">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'OWNER' | 'ADMIN' | 'STAFF')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-semibold focus:outline-none focus:border-[#5C7489]"
            >
              <option value="ADMIN">ADMIN (Full Dashboard)</option>
              <option value="STAFF">STAFF (Operasional / Produksi)</option>
              <option value="OWNER">OWNER (Super Admin)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-[#556473]">Password (Opsional)</label>
              <button
                type="button"
                onClick={() => setPassword(generateTempPassword())}
                className="text-[10px] font-bold text-[#5C7489] hover:underline"
              >
                Generate
              </button>
            </div>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kosongkan jika Google only"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] font-mono focus:outline-none focus:border-[#5C7489]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-[#7A8B99]">
            Begitu email ditambahkan, anggota tim langsung bisa klik <strong>Masuk dengan Google</strong> di halaman <code>/admin</code>.
          </p>
          <button
            type="submit"
            disabled={adding}
            className="px-5 py-2.5 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
            <span>Tambah ke Tim Admin</span>
          </button>
        </div>
      </form>

      {/* Team Members Table */}
      <div className="bg-white rounded-3xl border border-[#ECE6DC] shadow-xs overflow-hidden">
        <div className="p-5 border-b border-[#ECE6DC] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#5C7489]" />
            <h2 className="text-sm font-black text-[#14191F]">
              Daftar Tim Admin Terdaftar ({members.length})
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F5] text-[#7A8B99] font-bold uppercase tracking-wider text-[10px] border-b border-[#ECE6DC]">
              <tr>
                <th className="px-5 py-3">Anggota</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Metode Login</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE3]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#7A8B99]">
                    Memuat daftar tim...
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAF8F5]">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-[#14191F]">{m.name}</div>
                      <div className="text-[11px] font-mono text-[#5C7489] flex items-center gap-1">
                        <Mail className="w-3 h-3" />
                        <span>{m.email}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        value={m.role}
                        disabled={m.email.toLowerCase() === defaultEmail.toLowerCase()}
                        onChange={(e) =>
                          handleChangeRole(m, e.target.value as 'OWNER' | 'ADMIN' | 'STAFF')
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-bold disabled:opacity-60"
                      >
                        <option value="OWNER">OWNER</option>
                        <option value="ADMIN">ADMIN</option>
                        <option value="STAFF">STAFF</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDF3F7] text-[#3E5161]">
                          Google OAuth
                        </span>
                        {m.hasPassword && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Password Aktif
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          m.active
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {m.active ? 'AKTIF' : 'NONAKTIF'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(m);
                            setResetPassValue(generateTempPassword());
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EDF3F7] border border-[#DDD5C7] text-[11px] font-semibold text-[#14191F] inline-flex items-center gap-1"
                          title="Reset / Set Password Anggota"
                        >
                          <KeyRound className="w-3 h-3 text-[#5C7489]" />
                          <span>Reset Pass</span>
                        </button>
                        {m.email.toLowerCase() !== defaultEmail.toLowerCase() && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(m)}
                              className="p-1.5 rounded-xl bg-white border border-[#DDD5C7] text-[#556473] hover:text-[#14191F]"
                              title={m.active ? 'Nonaktifkan akses' : 'Aktifkan akses'}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMember(m)}
                              className="p-1.5 rounded-xl bg-white border border-red-200 text-red-500 hover:bg-red-50"
                              title="Hapus anggota"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Master Password Change + Google OAuth Redirect Info */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <form
          onSubmit={handleChangeMasterPassword}
          className="bg-white rounded-3xl border border-[#ECE6DC] p-6 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#5C7489]" />
            <h3 className="text-sm font-black text-[#14191F]">Ganti Password Master Admin</h3>
          </div>
          <p className="text-[11px] text-[#7A8B99]">
            Mengubah password login utama (<code>admin</code> / <code>{defaultEmail}</code>). Disimpan terenkripsi di database.
          </p>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type={showMasterPass ? 'text' : 'password'}
                minLength={6}
                required
                value={masterPass}
                onChange={(e) => setMasterPass(e.target.value)}
                placeholder="Password master baru (min. 6 karakter)"
                className="w-full pl-3.5 pr-10 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none focus:border-[#5C7489]"
              />
              <button
                type="button"
                onClick={() => setShowMasterPass((prev) => !prev)}
                aria-label={showMasterPass ? 'Sembunyikan password' : 'Lihat password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7A8B99] hover:text-[#14191F] p-1"
              >
                {showMasterPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={savingMaster}
              className="px-4 py-2 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold disabled:opacity-50"
            >
              {savingMaster ? '...' : 'Simpan'}
            </button>
          </div>
        </form>

        <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 shadow-xs space-y-3">
          <h3 className="text-sm font-black text-[#14191F]">Konfigurasi Login Google (Supabase)</h3>
          <p className="text-[11px] text-[#7A8B99] leading-relaxed">
            Pastikan di <strong>Supabase Dashboard → Authentication → URL Configuration → Redirect URLs</strong> sudah terdaftar URL berikut agar tombol <strong>Masuk dengan Google</strong> berjalan lancar:
          </p>
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7]">
            <code className="text-[11px] font-mono text-[#14191F] flex-1 truncate">{redirectUrl}</code>
            <button
              type="button"
              onClick={() => copyText(redirectUrl, 'redirect')}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#DDD5C7] text-[11px] font-semibold inline-flex items-center gap-1"
            >
              {copiedKey === 'redirect' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              <span>Copy</span>
            </button>
          </div>
        </div>
      </div>

      {/* Reset Member Password Modal */}
      {resetTarget && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-white rounded-3xl p-6 border border-[#E5DFD4] shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-black text-[#14191F]">Reset Password Anggota</h3>
              <p className="text-xs text-[#6C7E8E] mt-0.5">
                Set password baru untuk <strong>{resetTarget.name}</strong> ({resetTarget.email}).
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-[#556473]">Password Baru</label>
                <button
                  type="button"
                  onClick={() => setResetPassValue(generateTempPassword())}
                  className="text-[11px] font-bold text-[#5C7489] hover:underline"
                >
                  Generate Ulang
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={resetPassValue}
                  onChange={(e) => setResetPassValue(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono font-bold"
                />
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      `Login Admin WhereIsIt:\nURL: ${redirectUrl}\nEmail: ${resetTarget.email}\nPassword: ${resetPassValue}`,
                      'creds'
                    )
                  }
                  className="px-3 py-2 rounded-xl bg-[#EDF3F7] text-[#14191F] text-xs font-semibold inline-flex items-center gap-1"
                >
                  {copiedKey === 'creds' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy Info</span>
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#DDD5C7] text-xs font-semibold text-[#556473]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingReset}
                onClick={handleSaveMemberReset}
                className="px-5 py-2 rounded-xl bg-[#14191F] hover:bg-[#5C7489] text-white text-xs font-bold disabled:opacity-50"
              >
                {savingReset ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

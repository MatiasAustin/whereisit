'use client';

import React, { useState, useEffect } from 'react';
import { Discount } from '@/types';
import { formatRupiah } from '@/lib/utils';
import { Tag, Plus, Trash2, CheckCircle, Clock, X, Edit2 } from 'lucide-react';
import { useToast } from '@/lib/toastContext';

export default function DiscountsPage() {
  const { showSuccess, showError } = useToast();
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDiscount, setEditingDiscount] = useState<Discount | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    type: 'FREE_SHIPPING' as 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING',
    value: 0,
    minPurchase: 0,
    usageLimit: 100,
    status: 'ACTIVE' as 'ACTIVE' | 'DISABLED',
  });

  const fetchDiscounts = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/discounts');
      const data = await res.json();
      if (data.success) {
        setDiscounts(data.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDiscounts();
  }, []);

  const openCreateModal = () => {
    setEditingDiscount(null);
    setFormData({ code: '', type: 'FREE_SHIPPING', value: 0, minPurchase: 0, usageLimit: 100, status: 'ACTIVE' });
    setIsModalOpen(true);
  };

  const openEditModal = (d: Discount) => {
    setEditingDiscount(d);
    setFormData({
      code: d.code,
      type: d.type,
      value: Number(d.value || 0),
      minPurchase: Number(d.minPurchase || 0),
      usageLimit: Number(d.usageLimit || 0),
      status: d.status === 'ACTIVE' ? 'ACTIVE' : 'DISABLED',
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const isEdit = Boolean(editingDiscount);
      const res = await fetch('/api/discounts', {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEdit
            ? {
                id: editingDiscount!.id,
                code: formData.code.toUpperCase().trim(),
                type: formData.type,
                value: Number(formData.value || 0),
                minPurchase: Number(formData.minPurchase || 0),
                usageLimit: formData.usageLimit ? Number(formData.usageLimit) : undefined,
                status: formData.status,
              }
            : formData
        ),
      });
      const data = await res.json();
      if (data.success) {
        setIsModalOpen(false);
        setEditingDiscount(null);
        fetchDiscounts();
        setFormData({ code: '', type: 'FREE_SHIPPING', value: 0, minPurchase: 0, usageLimit: 100, status: 'ACTIVE' });
        showSuccess(
          isEdit
            ? `Kupon diskon "${formData.code}" berhasil diperbarui!`
            : `Kupon diskon "${formData.code}" berhasil dibuat!`
        );
      } else {
        showError(data.error || 'Gagal menyimpan diskon.');
      }
    } catch {
      showError('Gagal menyimpan kupon diskon.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this coupon code?')) return;
    try {
      await fetch(`/api/discounts?id=${id}`, { method: 'DELETE' });
      showSuccess('Kupon diskon berhasil dihapus.');
      fetchDiscounts();
    } catch (e) {
      showError('Gagal menghapus diskon.');
    }
  };

  const handleToggleStatus = async (d: Discount) => {
    const nextStatus = d.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    try {
      await fetch('/api/discounts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: d.id, status: nextStatus }),
      });
      showSuccess(`Status kupon "${d.code}" diubah menjadi ${nextStatus}.`);
      fetchDiscounts();
    } catch (e) {
      showError('Gagal mengubah status diskon.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-bold">Marketing & Growth</span>
          <h1 className="text-2xl font-black text-[#14191F]">Discounts & Promo Codes</h1>
          <p className="text-xs text-[#6C7E8E] mt-0.5">
            Configure percentage discounts, fixed vouchers, usage caps, and minimum cart amounts.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="px-4 py-2 rounded-xl bg-[#14191F] text-white text-xs font-bold hover:bg-[#5C7489] transition-colors flex items-center gap-1.5 shadow-md"
        >
          <Plus className="w-4 h-4" />
          <span>New Discount Code</span>
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-[#ECE6DC] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F5] text-[#7A8B99] font-bold uppercase tracking-wider text-[10px] border-b border-[#ECE6DC]">
              <tr>
                <th className="px-6 py-3.5">Promo Code</th>
                <th className="px-6 py-3.5">Discount Value</th>
                <th className="px-6 py-3.5">Min Cart Requirement</th>
                <th className="px-6 py-3.5">Redemption Count</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE3]">
              {discounts.map((d) => (
                <tr key={d.id} className="hover:bg-[#FAF8F5] transition-colors">
                  <td className="px-6 py-4">
                    <span className="font-mono font-bold text-sm bg-[#EDF3F7] text-[#5C7489] px-2.5 py-1 rounded-lg border border-[#D5E1E9]">
                      {d.code}
                    </span>
                  </td>

                  <td className="px-6 py-4 font-black text-[#14191F]">
                    {d.type === 'FREE_SHIPPING'
                      ? d.value > 0
                        ? `GRATIS ONGKIR (maks. ${formatRupiah(d.value)})`
                        : 'GRATIS ONGKIR 100%'
                      : d.type === 'PERCENTAGE'
                      ? `${d.value}% OFF`
                      : `${formatRupiah(d.value)} OFF`}
                  </td>

                  <td className="px-6 py-4 font-medium text-[#44505C]">
                    {d.minPurchase ? formatRupiah(d.minPurchase) : 'No minimum'}
                  </td>

                  <td className="px-6 py-4 font-semibold text-[#14191F]">
                    {d.usageCount} {d.usageLimit ? `/ ${d.usageLimit}` : 'uses'}
                  </td>

                  <td className="px-6 py-4">
                    <button
                      onClick={() => handleToggleStatus(d)}
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full transition-colors ${
                        d.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {d.status}
                    </button>
                  </td>

                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(d)}
                        className="p-1.5 rounded-lg text-[#5C7489] hover:bg-[#EDF3F7] transition-colors"
                        title="Edit Promo Code"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(d.id)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                        title="Delete Coupon"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-[#ECE6DC]">
            <div className="flex items-center justify-between border-b border-[#ECE6DC] pb-4 mb-4">
              <h3 className="text-lg font-bold text-[#14191F]">
                {editingDiscount ? `Edit Voucher "${editingDiscount.code}"` : 'Buat Kode Voucher Baru'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[#7A8B99] hover:text-[#14191F]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#44505C] mb-1">Coupon Code *</label>
                <input
                  type="text"
                  required
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. STUDIO20"
                  className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono font-bold uppercase focus:outline-none focus:border-[#5C7489]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#44505C] mb-1">Tipe Voucher</label>
                  <select
                    value={formData.type}
                    onChange={(e) => {
                      const nextType = e.target.value as 'PERCENTAGE' | 'FIXED' | 'FREE_SHIPPING';
                      setFormData({
                        ...formData,
                        type: nextType,
                        value: nextType === 'FREE_SHIPPING' ? 0 : formData.value || 10,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none"
                  >
                    <option value="FREE_SHIPPING">Gratis Ongkir (Free Shipping)</option>
                    <option value="PERCENTAGE">Persentase (%)</option>
                    <option value="FIXED">Potongan Nominal (IDR)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#44505C] mb-1">
                    {formData.type === 'FREE_SHIPPING'
                      ? 'Maks. Potongan Ongkir (0 = 100%)'
                      : 'Nilai Diskon *'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required={formData.type !== 'FREE_SHIPPING'}
                    value={formData.value}
                    onChange={(e) => setFormData({ ...formData, value: Number(e.target.value) })}
                    placeholder={
                      formData.type === 'FREE_SHIPPING'
                        ? '0 = Gratis 100%'
                        : formData.type === 'PERCENTAGE'
                        ? 'cth: 15'
                        : 'cth: 25000'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#44505C] mb-1">Min Spend (IDR)</label>
                  <input
                    type="number"
                    value={formData.minPurchase}
                    onChange={(e) => setFormData({ ...formData, minPurchase: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#44505C] mb-1">Max Redemptions</label>
                  <input
                    type="number"
                    value={formData.usageLimit}
                    onChange={(e) => setFormData({ ...formData, usageLimit: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs text-[#7A8B99] hover:bg-[#FAF8F5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#14191F] text-white text-xs font-bold hover:bg-[#5C7489]"
                >
                  {editingDiscount ? 'Simpan Perubahan' : 'Buat Voucher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

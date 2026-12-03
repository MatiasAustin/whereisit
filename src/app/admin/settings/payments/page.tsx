'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { StoreSettings, PaymentGatewayId, PaymentGatewayEnvironment } from '@/types';
import {
  CreditCard,
  Save,
  CheckCircle2,
  RefreshCw,
  Copy,
  Check,
  ExternalLink,
  Webhook,
  KeyRound,
  Globe,
  AlertCircle,
  Layers,
} from 'lucide-react';
import { useToast } from '@/lib/toastContext';

interface GatewayCatalogItem {
  id: PaymentGatewayId;
  name: string;
  tagline: string;
  badge: string;
  supportedChannels: string[];
  docsUrl: string;
  dashboardUrl: string;
}

export default function PaymentsSettingsPage() {
  const { showSuccess, showError } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [registeringWebhook, setRegisteringWebhook] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [catalog, setCatalog] = useState<GatewayCatalogItem[]>([]);
  const [selectedTab, setSelectedTab] = useState<PaymentGatewayId>('mayar');
  const [activeGateway, setActiveGateway] = useState<PaymentGatewayId>('mayar');
  const [allowSimulation, setAllowSimulation] = useState(true);

  const [testStatus, setTestStatus] = useState<{
    tested: boolean;
    connected: boolean;
    message: string;
  } | null>(null);

  const [mayarForm, setMayarForm] = useState({
    enabled: true,
    environment: 'production' as PaymentGatewayEnvironment,
    apiKey: '',
    apiKeyMasked: '',
    hasApiKey: false,
    webhookToken: 'whereisit-mayar-secret',
    paymentMode: 'invoice' as 'invoice' | 'single_payment' | 'payme_link',
    expiryHours: 24,
    payMeLink: 'https://mayar.to/kalanaspaceroastery',
    customerPortalUrl: 'https://kalanaspaceroastery.myr.id/portal',
    webhookUrl: '',
  });

  const [midtransForm, setMidtransForm] = useState({
    enabled: false,
    environment: 'sandbox' as PaymentGatewayEnvironment,
    serverKey: '',
    serverKeyMasked: '',
    hasServerKey: false,
    clientKey: '',
    merchantId: '',
    webhookUrl: '',
  });

  const [xenditForm, setXenditForm] = useState({
    enabled: false,
    environment: 'sandbox' as PaymentGatewayEnvironment,
    secretKey: '',
    secretKeyMasked: '',
    hasSecretKey: false,
    callbackToken: '',
    webhookUrl: '',
  });

  const [tripayForm, setTripayForm] = useState({
    enabled: false,
    environment: 'sandbox' as PaymentGatewayEnvironment,
    apiKey: '',
    apiKeyMasked: '',
    hasApiKey: false,
    privateKey: '',
    privateKeyMasked: '',
    merchantCode: '',
    defaultChannel: 'QRIS',
    webhookUrl: '',
  });

  const [dokuForm, setDokuForm] = useState({
    enabled: false,
    environment: 'sandbox' as PaymentGatewayEnvironment,
    clientId: '',
    secretKey: '',
    secretKeyMasked: '',
    hasSecretKey: false,
    webhookUrl: '',
  });

  const fetchAllPaymentConfigs = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, gwRes] = await Promise.all([
        fetch(`/api/settings?_t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()),
        fetch('/api/admin/payments').then((r) => r.json()),
      ]);

      if (settingsRes.success && settingsRes.data) {
        const loaded = settingsRes.data as StoreSettings;
        setSettings({
          ...loaded,
          paymentMethods: Array.isArray(loaded.paymentMethods) ? loaded.paymentMethods : [],
        });
      }

      if (gwRes.success && gwRes.config) {
        setCatalog(gwRes.catalog || []);
        setActiveGateway(gwRes.config.activeGateway || 'mayar');
        setSelectedTab(gwRes.config.activeGateway || 'mayar');
        setAllowSimulation(Boolean(gwRes.config.allowSandboxSimulationWhenUnconfigured));

        const g = gwRes.config.gateways;
        if (g?.mayar) {
          setMayarForm({
            enabled: Boolean(g.mayar.enabled),
            environment: g.mayar.environment || 'production',
            apiKey: '',
            apiKeyMasked: g.mayar.apiKeyMasked || '',
            hasApiKey: Boolean(g.mayar.hasApiKey),
            webhookToken: g.mayar.webhookToken || 'whereisit-mayar-secret',
            paymentMode: g.mayar.paymentMode || 'invoice',
            expiryHours: Number(g.mayar.expiryHours || 24),
            payMeLink: g.mayar.payMeLink || 'https://mayar.to/kalanaspaceroastery',
            customerPortalUrl:
              g.mayar.customerPortalUrl || 'https://kalanaspaceroastery.myr.id/portal',
            webhookUrl: g.mayar.webhookUrl || '',
          });
        }
        if (g?.midtrans) {
          setMidtransForm({
            enabled: Boolean(g.midtrans.enabled),
            environment: g.midtrans.environment || 'sandbox',
            serverKey: '',
            serverKeyMasked: g.midtrans.serverKeyMasked || '',
            hasServerKey: Boolean(g.midtrans.hasServerKey),
            clientKey: g.midtrans.clientKey || '',
            merchantId: g.midtrans.merchantId || '',
            webhookUrl: g.midtrans.webhookUrl || '',
          });
        }
        if (g?.xendit) {
          setXenditForm({
            enabled: Boolean(g.xendit.enabled),
            environment: g.xendit.environment || 'sandbox',
            secretKey: '',
            secretKeyMasked: g.xendit.secretKeyMasked || '',
            hasSecretKey: Boolean(g.xendit.hasSecretKey),
            callbackToken: g.xendit.callbackToken || '',
            webhookUrl: g.xendit.webhookUrl || '',
          });
        }
        if (g?.tripay) {
          setTripayForm({
            enabled: Boolean(g.tripay.enabled),
            environment: g.tripay.environment || 'sandbox',
            apiKey: '',
            apiKeyMasked: g.tripay.apiKeyMasked || '',
            hasApiKey: Boolean(g.tripay.hasApiKey),
            privateKey: '',
            privateKeyMasked: g.tripay.privateKeyMasked || '',
            merchantCode: g.tripay.merchantCode || '',
            defaultChannel: g.tripay.defaultChannel || 'QRIS',
            webhookUrl: g.tripay.webhookUrl || '',
          });
        }
        if (g?.doku) {
          setDokuForm({
            enabled: Boolean(g.doku.enabled),
            environment: g.doku.environment || 'sandbox',
            clientId: g.doku.clientId || '',
            secretKey: '',
            secretKeyMasked: g.doku.secretKeyMasked || '',
            hasSecretKey: Boolean(g.doku.hasSecretKey),
            webhookUrl: g.doku.webhookUrl || '',
          });
        }
      }
    } catch {
      showError('Gagal memuat konfigurasi payment gateway.');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    fetchAllPaymentConfigs();
  }, [fetchAllPaymentConfigs]);

  const handleToggleChannelActive = (index: number) => {
    if (!settings) return;
    const pm = [...(settings.paymentMethods || [])];
    if (!pm[index]) return;
    pm[index].active = !pm[index].active;
    setSettings({ ...settings, paymentMethods: pm });
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const [gwRes, settingsRes] = await Promise.all([
        fetch('/api/admin/payments', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activeGateway,
            allowSandboxSimulationWhenUnconfigured: allowSimulation,
            gateways: {
              mayar: {
                enabled: mayarForm.enabled,
                environment: mayarForm.environment,
                apiKey: mayarForm.apiKey,
                webhookToken: mayarForm.webhookToken,
                paymentMode: mayarForm.paymentMode,
                expiryHours: Number(mayarForm.expiryHours) || 24,
                payMeLink: mayarForm.payMeLink.trim(),
                customerPortalUrl: mayarForm.customerPortalUrl.trim(),
              },
              midtrans: {
                enabled: midtransForm.enabled,
                environment: midtransForm.environment,
                serverKey: midtransForm.serverKey,
                clientKey: midtransForm.clientKey,
                merchantId: midtransForm.merchantId,
              },
              xendit: {
                enabled: xenditForm.enabled,
                environment: xenditForm.environment,
                secretKey: xenditForm.secretKey,
                callbackToken: xenditForm.callbackToken,
              },
              tripay: {
                enabled: tripayForm.enabled,
                environment: tripayForm.environment,
                apiKey: tripayForm.apiKey,
                privateKey: tripayForm.privateKey,
                merchantCode: tripayForm.merchantCode,
                defaultChannel: tripayForm.defaultChannel,
              },
              doku: {
                enabled: dokuForm.enabled,
                environment: dokuForm.environment,
                clientId: dokuForm.clientId,
                secretKey: dokuForm.secretKey,
              },
            },
          }),
        }).then((r) => r.json()),
        settings
          ? fetch('/api/settings', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ paymentMethods: settings.paymentMethods }),
            })
          : Promise.resolve({ ok: true }),
      ]);

      if (gwRes.success && settingsRes.ok) {
        showSuccess(gwRes.message || 'Konfigurasi Payment Gateway berhasil disimpan!');
        await fetchAllPaymentConfigs();
      } else {
        showError(gwRes.error || 'Gagal menyimpan konfigurasi payment gateway.');
      }
    } catch {
      showError('Terjadi kesalahan jaringan saat menyimpan.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestGateway = async (provider: PaymentGatewayId) => {
    setTesting(true);
    setTestStatus(null);
    try {
      let credentials: Record<string, any> = {};
      if (provider === 'mayar') {
        credentials = {
          apiKey: mayarForm.apiKey || undefined,
          environment: mayarForm.environment,
        };
      } else if (provider === 'midtrans') {
        credentials = {
          serverKey: midtransForm.serverKey || undefined,
          environment: midtransForm.environment,
        };
      } else if (provider === 'xendit') {
        credentials = {
          secretKey: xenditForm.secretKey || undefined,
          environment: xenditForm.environment,
        };
      } else if (provider === 'tripay') {
        credentials = {
          apiKey: tripayForm.apiKey || undefined,
          environment: tripayForm.environment,
        };
      } else if (provider === 'doku') {
        credentials = {
          clientId: dokuForm.clientId || undefined,
          environment: dokuForm.environment,
        };
      }

      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test_connection',
          provider,
          credentials,
        }),
      });
      const data = await res.json();
      const info = data.data;
      setTestStatus({
        tested: true,
        connected: Boolean(info?.connected),
        message: info?.message || (data.success ? 'Koneksi berhasil!' : 'Koneksi gagal'),
      });
      if (info?.connected) {
        showSuccess(info.message);
      } else {
        showError(info?.message || 'Koneksi gagal diverifikasi');
      }
    } catch (err: any) {
      showError(err.message || 'Gagal menguji koneksi gateway');
    } finally {
      setTesting(false);
    }
  };

  const handleRegisterMayarWebhook = async () => {
    setRegisteringWebhook(true);
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'register_mayar_webhook',
          credentials: {
            apiKey: mayarForm.apiKey || undefined,
            environment: mayarForm.environment,
            webhookToken: mayarForm.webhookToken,
          },
          urlHook: mayarForm.webhookUrl,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showSuccess(data.message || 'Webhook berhasil didaftarkan ke Mayar!');
      } else {
        showError(data.error || 'Gagal mendaftarkan webhook ke Mayar');
      }
    } catch (err: any) {
      showError(err.message || 'Gagal menghubungi Mayar API');
    } finally {
      setRegisteringWebhook(false);
    }
  };

  const handleCopyWebhook = (url: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    showSuccess('URL Webhook disalin!');
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-[#7A8B99]">
        Memuat konfigurasi Payment Gateways...
      </div>
    );
  }

  const currentCatalog =
    catalog.find((c) => c.id === selectedTab) ||
    ({
      id: 'mayar',
      name: 'Mayar Payment Gateway',
      tagline: 'Headless Payment & Invoice API (QRIS, Virtual Account, E-Wallet, Kartu Kredit)',
      badge: 'Primary / Active',
      supportedChannels: ['QRIS Instant', 'Virtual Account', 'E-Wallet', 'Credit Card'],
      docsUrl: 'https://docs.mayar.id',
      dashboardUrl: 'https://web.mayar.id',
    } as GatewayCatalogItem);

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#ECE6DC]">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#5C7489] font-semibold">
            Payment Gateways
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#14191F] mt-0.5">
            Integrasi Pembayaran &amp; Webhook
          </h1>
          <p className="text-sm text-[#6C7E8E] mt-1">
            Terintegrasi penuh dengan <strong>Mayar</strong> serta mendukung Clicky, Midtrans, Xendit, Tripay, dan DOKU.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAllPaymentConfigs}
          className="h-10 px-4 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#FAF8F5] transition-colors inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Segarkan</span>
        </button>
      </div>

      {/* Active Primary Gateway Banner */}
      <div className="p-6 rounded-3xl bg-[#14191F] text-white border border-[#232D37] shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-[#5C7489]/25 text-[#8BA1B4] border border-[#5C7489]/30">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-[#8BA1B4]">Gateway Aktif:</span>
              <span className="px-3 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
                {activeGateway.toUpperCase()}
              </span>
            </div>
            <h2 className="text-lg font-bold mt-0.5">
              {catalog.find((c) => c.id === activeGateway)?.name || 'Mayar Payment Gateway'}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <label className="text-xs text-[#8E9FAA] font-medium">Pilih Gateway Utama:</label>
          <select
            value={activeGateway}
            onChange={(e) => {
              const val = e.target.value as PaymentGatewayId;
              setActiveGateway(val);
              setSelectedTab(val);
            }}
            className="h-10 px-3.5 rounded-xl bg-[#1E2630] border border-[#2E3C4B] text-white text-xs font-semibold focus:outline-none focus:border-[#8BA1B4]"
          >
            {catalog.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Provider Selector Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {catalog.map((gw) => {
          const isSelected = selectedTab === gw.id;
          const isPrimary = activeGateway === gw.id;
          return (
            <button
              key={gw.id}
              type="button"
              onClick={() => {
                setSelectedTab(gw.id);
                setTestStatus(null);
              }}
              className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                isSelected
                  ? 'border-[#5C7489] bg-[#EDF3F7] ring-1 ring-[#5C7489]'
                  : 'border-[#ECE6DC] bg-white hover:border-[#8BA1B4]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs font-bold text-[#14191F] uppercase">{gw.id}</span>
                {isPrimary && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                    Aktif
                  </span>
                )}
              </div>
              <p className="text-xs text-[#556473] truncate">{gw.name}</p>
            </button>
          );
        })}
      </div>

      {testStatus && (
        <div
          className={`p-4 rounded-2xl border text-sm flex items-center gap-3 ${
            testStatus.connected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {testStatus.connected ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          )}
          <span className="font-medium">{testStatus.message}</span>
        </div>
      )}

      <form onSubmit={handleSaveAll} className="space-y-6">
        <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#ECE6DC]">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-lg font-bold text-[#14191F]">{currentCatalog.name}</h3>
                {activeGateway === currentCatalog.id && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Gateway Utama
                  </span>
                )}
              </div>
              <p className="text-xs text-[#6C7E8E] mt-1">{currentCatalog.tagline}</p>
            </div>

            <div className="flex items-center gap-2">
              {activeGateway !== currentCatalog.id && (
                <button
                  type="button"
                  onClick={() => setActiveGateway(currentCatalog.id)}
                  className="h-10 px-4 rounded-xl bg-[#EDF3F7] text-[#3E5161] hover:bg-[#5C7489] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Jadikan Utama
                </button>
              )}

              <button
                type="button"
                onClick={() => handleTestGateway(currentCatalog.id)}
                disabled={testing}
                className="h-10 px-4 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#ECE6DC] transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
                <span>{testing ? 'Menguji...' : 'Uji Koneksi'}</span>
              </button>

              <a
                href={currentCatalog.dashboardUrl}
                target="_blank"
                rel="noreferrer"
                className="h-10 w-10 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-[#556473] hover:text-[#14191F] flex items-center justify-center"
                title={`Dashboard ${currentCatalog.name}`}
              >
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* 1. MAYAR */}
          {selectedTab === 'mayar' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Environment Mode
                  </label>
                  <select
                    value={mayarForm.environment}
                    onChange={(e) =>
                      setMayarForm({
                        ...mayarForm,
                        environment: e.target.value as PaymentGatewayEnvironment,
                      })
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-medium"
                  >
                    <option value="sandbox">Sandbox (api.mayar.io)</option>
                    <option value="production">Production (api.mayar.id)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Metode Pembayaran Mayar
                  </label>
                  <select
                    value={mayarForm.paymentMode}
                    onChange={(e) =>
                      setMayarForm({
                        ...mayarForm,
                        paymentMode: e.target.value as 'invoice' | 'single_payment' | 'payme_link',
                      })
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-medium"
                  >
                    <option value="invoice">Invoice API (/hl/v1/invoice/create)</option>
                    <option value="single_payment">Single Payment (/hl/v1/payment/create)</option>
                    <option value="payme_link">PayMe Link Instan (Redirect Langsung)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Masa Berlaku Invoice (Jam)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={mayarForm.expiryHours}
                    onChange={(e) =>
                      setMayarForm({ ...mayarForm, expiryHours: Number(e.target.value) || 24 })
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-medium"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#44505C]">
                    <KeyRound className="w-3.5 h-3.5 text-[#5C7489]" />
                    <span>Mayar API Key (Bearer Token)</span>
                  </label>
                  {mayarForm.hasApiKey ? (
                    <span className="text-xs text-emerald-700 bg-emerald-50 px-3 py-0.5 rounded-full font-mono border border-emerald-200">
                      Tersimpan ({mayarForm.apiKeyMasked})
                    </span>
                  ) : (
                    <span className="text-xs text-amber-800 bg-amber-50 px-3 py-0.5 rounded-full font-medium border border-amber-200">
                      Mode Simulasi Aktif
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={mayarForm.apiKey}
                  onChange={(e) => setMayarForm({ ...mayarForm, apiKey: e.target.value })}
                  placeholder={
                    mayarForm.hasApiKey
                      ? 'Masukkan API Key baru untuk mengganti (kosongkan jika tetap)'
                      : 'Tempel Mayar API Key dari Dashboard Mayar > API Keys'
                  }
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                />
              </div>

              {/* PayMe Link & Customer Portal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#44505C]">PayMe Link</label>
                    {mayarForm.payMeLink && (
                      <a
                        href={mayarForm.payMeLink}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[#5C7489] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Buka Link PayMe</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <input
                    type="url"
                    value={mayarForm.payMeLink}
                    onChange={(e) => setMayarForm({ ...mayarForm, payMeLink: e.target.value })}
                    placeholder="https://mayar.to/..."
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono"
                  />
                  <p className="text-[11px] text-[#7A8B99] mt-1">
                    Link pembayaran instan Mayar (QRIS, Virtual Account, E-Wallet, Kartu).
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-[#44505C]">
                      Portal Pelanggan (Customer Portal)
                    </label>
                    {mayarForm.customerPortalUrl && (
                      <a
                        href={mayarForm.customerPortalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[#5C7489] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Buka Portal</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <input
                    type="url"
                    value={mayarForm.customerPortalUrl}
                    onChange={(e) =>
                      setMayarForm({ ...mayarForm, customerPortalUrl: e.target.value })
                    }
                    placeholder="https://....myr.id/portal"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-xs font-mono"
                  />
                  <p className="text-[11px] text-[#7A8B99] mt-1">
                    Portal mandiri pelanggan untuk cek invoice dan unduh bukti kwitansi resmi.
                  </p>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D7] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Webhook className="w-4 h-4 text-[#5C7489]" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#14191F]">
                      Webhook Callback Mayar
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-[#5C7489] bg-white px-2.5 py-0.5 rounded-md border border-[#E8E2D7]">
                    payment.received
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#44505C] mb-1">
                      Webhook Token
                    </label>
                    <input
                      type="text"
                      value={mayarForm.webhookToken}
                      onChange={(e) =>
                        setMayarForm({ ...mayarForm, webhookToken: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-white border border-[#DDD5C7] text-xs font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#44505C] mb-1">
                      URL Webhook
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={mayarForm.webhookUrl}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-[#DDD5C7] text-xs font-mono text-[#556473]"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopyWebhook(mayarForm.webhookUrl)}
                        className="h-10 px-3.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-semibold text-[#14191F] hover:bg-[#ECE6DC] transition-colors flex items-center gap-1 shrink-0"
                      >
                        {copiedUrl ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedUrl ? 'Disalin' : 'Salin'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E8E2D7]">
                  <p className="text-xs text-[#556473]">
                    Daftarkan URL Webhook otomatis ke server Mayar via API.
                  </p>
                  <button
                    type="button"
                    onClick={handleRegisterMayarWebhook}
                    disabled={registeringWebhook}
                    className="h-10 px-4 rounded-xl bg-[#5C7489] hover:bg-[#485D6F] text-white text-xs font-semibold transition-colors flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>
                      {registeringWebhook ? 'Mendaftarkan...' : 'Register Webhook ke Mayar'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. CLICKY */}
          {selectedTab === 'clicky' && (
            <div className="p-5 rounded-2xl bg-[#FAF8F5] border border-[#E8E2D7] text-sm text-[#44505C] space-y-2">
              <p className="font-semibold text-[#14191F]">
                Tautan Pembayaran Clicky (Batch 2 Keychain Strava)
              </p>
              <p className="text-xs text-[#556473]">
                Menggunakan tautan pembayaran langsung Clicky untuk 3 varian (Tanpa Kartu, E-Money, Flazz) dan 2 wilayah pengiriman (Jabodetabek Rp16.000 &amp; Luar Jabodetabek Rp20.000).
              </p>
            </div>
          )}

          {/* 3. MIDTRANS */}
          {selectedTab === 'midtrans' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Environment
                  </label>
                  <select
                    value={midtransForm.environment}
                    onChange={(e) =>
                      setMidtransForm({
                        ...midtransForm,
                        environment: e.target.value as PaymentGatewayEnvironment,
                      })
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm"
                  >
                    <option value="sandbox">Sandbox</option>
                    <option value="production">Production</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Server Key
                  </label>
                  <input
                    type="password"
                    value={midtransForm.serverKey}
                    onChange={(e) =>
                      setMidtransForm({ ...midtransForm, serverKey: e.target.value })
                    }
                    placeholder="SB-Mid-server-xxx / Mid-server-xxx"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 4. XENDIT */}
          {selectedTab === 'xendit' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Secret API Key
                  </label>
                  <input
                    type="password"
                    value={xenditForm.secretKey}
                    onChange={(e) =>
                      setXenditForm({ ...xenditForm, secretKey: e.target.value })
                    }
                    placeholder="xnd_development_... / xnd_production_..."
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                    Callback Verification Token
                  </label>
                  <input
                    type="text"
                    value={xenditForm.callbackToken}
                    onChange={(e) =>
                      setXenditForm({ ...xenditForm, callbackToken: e.target.value })
                    }
                    placeholder="x-callback-token"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 5. TRIPAY */}
          {selectedTab === 'tripay' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Merchant Code
                </label>
                <input
                  type="text"
                  value={tripayForm.merchantCode}
                  onChange={(e) =>
                    setTripayForm({ ...tripayForm, merchantCode: e.target.value })
                  }
                  placeholder="T12345"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  API Key
                </label>
                <input
                  type="password"
                  value={tripayForm.apiKey}
                  onChange={(e) => setTripayForm({ ...tripayForm, apiKey: e.target.value })}
                  placeholder="DEV-xxxx"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Private Key
                </label>
                <input
                  type="password"
                  value={tripayForm.privateKey}
                  onChange={(e) =>
                    setTripayForm({ ...tripayForm, privateKey: e.target.value })
                  }
                  placeholder="xxxx-xxxx"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                />
              </div>
            </div>
          )}

          {/* 6. DOKU */}
          {selectedTab === 'doku' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Client ID
                </label>
                <input
                  type="text"
                  value={dokuForm.clientId}
                  onChange={(e) => setDokuForm({ ...dokuForm, clientId: e.target.value })}
                  placeholder="BRN-xxxx"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#44505C] mb-1.5">
                  Secret Key
                </label>
                <input
                  type="password"
                  value={dokuForm.secretKey}
                  onChange={(e) => setDokuForm({ ...dokuForm, secretKey: e.target.value })}
                  placeholder="SK-xxxx"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#FAF8F5] border border-[#DDD5C7] text-sm font-mono"
                />
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#ECE6DC] flex items-center gap-3">
            <input
              id="chk-sim-fallback"
              type="checkbox"
              checked={allowSimulation}
              onChange={(e) => setAllowSimulation(e.target.checked)}
              className="w-4 h-4 rounded text-[#5C7489]"
            />
            <label htmlFor="chk-sim-fallback" className="text-xs text-[#44505C] cursor-pointer">
              Aktifkan Simulator Sandbox jika API Key belum diisi (memudahkan tes alur checkout).
            </label>
          </div>
        </div>

        {settings && (
          <div className="bg-white rounded-3xl border border-[#ECE6DC] p-6 sm:p-8 shadow-2xs space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#5C7489]" />
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#14191F]">
                Channel Pembayaran Aktif
              </h4>
            </div>

            <div className="divide-y divide-[#F0EBE3]">
              {(settings.paymentMethods || []).map((pm, idx) => (
                <div key={idx} className="py-3.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={pm.active}
                      onChange={() => handleToggleChannelActive(idx)}
                      className="w-4 h-4 rounded text-[#5C7489]"
                    />
                    <span className="font-semibold text-[#14191F]">{pm.name}</span>
                  </div>

                  <span
                    className={`text-xs font-semibold px-3 py-1 rounded-full ${
                      pm.active
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {pm.active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-12 px-8 rounded-full bg-[#14191F] text-white text-sm font-semibold hover:bg-[#5C7489] transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

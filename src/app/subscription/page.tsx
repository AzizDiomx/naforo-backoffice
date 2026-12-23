'use client';

import { useEffect, useState, useMemo } from 'react';
import Layout from '@/components/Layout';
import { api, ApiError } from '@/lib/api';
import { handleFormError, showFormSuccess } from '@/lib/form-errors';
import {
  Gem,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Building,
  Users,
  Upload,
  Download,
  Calculator,
  Sparkles,
  ShieldCheck,
  Zap,
  Check,
  AlertOctagon,
  Clock,
  ShieldAlert,
  Database,
  ArrowRight,
  CreditCard,
  Smartphone,
  Landmark,
  X,
  FileText,
  Lock,
  Layers,
  HelpCircle,
  ExternalLink,
  Headphones,
  Phone,
  Mail,
  MessageSquare,
  RefreshCw
} from 'lucide-react';

export default function SubscriptionPage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [mySub, setMySub] = useState<any>(null);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [showStarterContact, setShowStarterContact] = useState(false);

  // Tabs: 'overview' | 'plans' | 'invoices' | 'data'
  const [activeTab, setActiveTab] = useState<'overview' | 'plans' | 'invoices' | 'data'>('overview');

  // Plan Selection & Checkout Modal (Trimestriel 3 mois ou Annuel 12 mois)
  const [billingCycle, setBillingCycle] = useState<'quarterly' | 'yearly'>('quarterly');
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<any | null>(null);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);

  // Checkout Form States
  const [checkoutTab, setCheckoutTab] = useState<'saspay' | 'manual'>('saspay');
  const [saspayConfig, setSaspayConfig] = useState<{
    configured: boolean;
    mode: 'sandbox' | 'live' | 'unconfigured';
    supportedNetworks?: Array<{ code: string; label: string; country: string }>;
  }>({ configured: false, mode: 'unconfigured' });
  const [saspaySubMode, setSaspaySubMode] = useState<'checkout' | 'softpay'>('checkout');
  const [saspayCountry, setSaspayCountry] = useState('CI');
  const [saspayNetwork, setSaspayNetwork] = useState('wave_ci');
  const [saspayPhone, setSaspayPhone] = useState('');
  const [saspayOtp, setSaspayOtp] = useState('');
  const [pendingSaspayRef, setPendingSaspayRef] = useState<string | null>(null);
  const [pendingSaspayCheckoutUrl, setPendingSaspayCheckoutUrl] = useState<string | null>(null);
  const [saspayInstructions, setSaspayInstructions] = useState<string | null>(null);
  const [verifyingSaspayRef, setVerifyingSaspayRef] = useState<string | null>(null);
  const [saspayReturnBanner, setSaspayReturnBanner] = useState<{
    type: 'success' | 'pending' | 'error';
    message: string;
    reference?: string;
  } | null>(null);

  const [paymentMethod, setPaymentMethod] = useState('wave');
  const [transactionNumber, setTransactionNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [checkoutErrors, setCheckoutErrors] = useState<Record<string, string>>({});

  // Interactive Agency Savings Calculator State
  const [calcPropertyCount, setCalcPropertyCount] = useState<number>(6);
  const [calcAvgRent, setCalcAvgRent] = useState<number>(250000);

  const loadData = () => {
    setLoading(true);

    Promise.all([
      api.get('/subscriptions/plans').catch(() => []),
      api.get('/subscriptions/me').catch(() => null),
      api.get('/subscriptions/payments/history').catch(() => []),
      api.get('/subscriptions/saspay/config').catch(() => ({ configured: false, mode: 'unconfigured' })),
    ])
      .then(([plansData, mySubData, historyData, spConfig]) => {
        const pList = Array.isArray(plansData) ? plansData : plansData?.items || plansData?.data || [];
        setPlans(pList);

        if (mySubData) {
          setMySub(mySubData);
          window.dispatchEvent(new Event('subscription-updated'));
        }

        const hList = Array.isArray(historyData) ? historyData : historyData?.items || historyData?.data || [];
        setPaymentHistory(hList);

        if (spConfig && typeof spConfig === 'object') {
          const cfg = spConfig.data || spConfig;
          setSaspayConfig({
            configured: Boolean(cfg.configured),
            mode: cfg.mode || 'unconfigured',
            supportedNetworks: Array.isArray(cfg.supportedNetworks) ? cfg.supportedNetworks : undefined,
          });
        }
      })
      .catch((err) => {
        handleFormError(err, 'Erreur lors du chargement des informations d’abonnement.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Vérification serveur-à-serveur d'une transaction SasPay par référence
  const handleVerifySaspay = async (reference: string) => {
    setVerifyingSaspayRef(reference);
    try {
      const res: any = await api.get(`/subscriptions/saspay/verify/${encodeURIComponent(reference)}`);
      const payload = res?.data || res;
      if (payload?.status === 'validated' || payload?.activated) {
        setSaspayReturnBanner({
          type: 'success',
          message: payload?.message || 'Paiement confirmé par SasPay ! Votre abonnement est désormais actif.',
          reference,
        });
        showFormSuccess(payload?.message || 'Paiement confirmé par SasPay ! Abonnement activé.');
        setPendingSaspayRef(null);
        setShowCheckoutModal(false);
        loadData();
      } else if (payload?.status === 'rejected') {
        setSaspayReturnBanner({
          type: 'error',
          message: payload?.message || 'Le paiement SasPay a été refusé ou annulé.',
          reference,
        });
        loadData();
      } else {
        setSaspayReturnBanner({
          type: 'pending',
          message: payload?.message || 'Paiement en attente de confirmation Mobile Money sur SasPay.',
          reference,
        });
      }
    } catch (err) {
      handleFormError(err, 'Impossible de vérifier le statut du paiement SasPay pour le moment.');
    } finally {
      setVerifyingSaspayRef(null);
    }
  };

  useEffect(() => {
    loadData();

    // Détecter un retour depuis la page de paiement SasPay (?saspay_ref=SUB-...)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const saspayRef = params.get('saspay_ref');
      if (saspayRef) {
        handleVerifySaspay(saspayRef);
        params.delete('saspay_ref');
        const cleanQuery = params.toString();
        const nextUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const formatFcfa = (val: number | string | undefined | null) => {
    const num = Number(val || 0);
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(num) + ' FCFA';
  };

  // Safe feature list extraction
  const FEATURE_LABELS: Record<string, string> = {
    email_reminders: 'Relances Email automatiques',
    standard_pdf: 'Quittances PDF conformes & horodatées',
    dashboard: 'Tableau de bord analytique & suivi des loyers',
    sms_whatsapp: 'Relances SMS automatiques (Twilio)',
    mobile_money_autovalidate: 'Paiements Mobile Money (Wave, Orange, MTN, Moov)',
    qr_code_verification: 'Quittances certifiées avec QR Code cryptographique',
    excel_export: 'Exports comptables Excel (.xlsx) & DGI',
    ged_vault: 'Coffre-fort GED & pièces justificatives',
    chat_encrypted: 'Messagerie locataires intégrée chiffrée',
    incident_management: 'Gestion des pannes & tickets d\'intervention',
    multi_users: 'Multi-gestionnaires & collaborateurs d’agence',
    managers_portfolio: 'Portefeuilles cloisonnés par gérant',
    landlords_crg: 'Espace Bailleurs & Comptes-Rendus de Gestion (CRG)',
    expense_workflow: 'Circuit de validation des dépenses & travaux',
    risk_scoring: 'Scoring prédictif de risque locataire',
    advanced_stats: 'Statistiques avancées par lot & bien',
    white_label: 'Marque Blanche Agence (Logo, couleurs, cachet)',
    e_signature: 'Signature électronique OTP des baux',
    digital_inspections: 'États des Lieux numériques d\'entrée & sortie (Photos & signatures)',
    whatsapp_reminders: 'Relances de loyers par WhatsApp direct & modèles personnalisés',
    agency_mandates: 'Mandats de gérance & multi-bailleurs',
    dgi_accounting_export: 'Conformité fiscale & bilans DGI',
    api_webhooks: 'Accès API & intégrations webhooks',
    priority_support_sla: 'Support prioritaire dédié & SLA 99.9%',
    basic_support: 'Support standard par e-mail',
  };

  const formatFeatureLabel = (feat: string): string => {
    return FEATURE_LABELS[feat] || feat;
  };

  const getRawPlanFeatures = (plan: any): string[] => {
    if (!plan) return [];
    if (Array.isArray(plan.features)) return plan.features;
    try {
      const parsed = JSON.parse(plan.features || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  // Filtre strictement les jetons techniques quota:* pour ne jamais les exposer bruts dans la liste client
  const getPlanFeatures = (plan: any): string[] => {
    return getRawPlanFeatures(plan).filter((f) => typeof f === 'string' && !f.startsWith('quota:'));
  };

  const getPlanExtendedQuotaSummary = (plan: any) => {
    const raw = getRawPlanFeatures(plan);
    const code = (plan?.code || '').toLowerCase();
    const isExp = code.includes('expert') || code.includes('agency');
    const isPro = code.includes('pro');
    const getVal = (key: string, fallback: number) => {
      const tok = raw.find((f) => typeof f === 'string' && f.startsWith(`quota:${key}:`));
      if (!tok) return fallback;
      const n = Number(tok.split(':')[2]);
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      maxStaff: getVal('staff', isExp ? 9999 : isPro ? 2 : 1),
      maxWhatsappMonthly: getVal('whatsapp', isExp ? 1000 : isPro ? 100 : 0),
      maxLandlords: getVal('landlords', isExp ? 9999 : isPro ? 5 : 0),
    };
  };

  // Calculate price dynamically based on plan & cycle (priceMonthlyXof = tarif pour 3 mois)
  const calculatePlanPrice = (plan: any, cycle: 'quarterly' | 'yearly') => {
    if (!plan) return 0;
    const baseQuarterly = Number(plan.priceMonthlyXof || 0);
    if (baseQuarterly === 0) return 0;

    const discountPercent = Number(plan.yearlyDiscountPercent ?? 20);
    if (cycle === 'yearly') {
      return Math.round(baseQuarterly * 4 * (1 - discountPercent / 100));
    }
    return Math.round(baseQuarterly);
  };

  // Open Checkout for a chosen plan
  const handleOpenCheckout = (plan: any) => {
    setSelectedPlanForCheckout(plan);
    setTransactionNumber('');
    setProofFile(null);
    setCheckoutErrors({});
    setPendingSaspayRef(null);
    setPendingSaspayCheckoutUrl(null);
    setSaspayInstructions(null);
    setSaspayOtp('');
    setCheckoutTab(saspayConfig.configured ? 'saspay' : 'saspay');
    setShowCheckoutModal(true);
  };

  // Initier un paiement instantané via l'agrégateur SasPay (Checkout hébergé ou Push Softpay)
  const handleInitiateSaspay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanForCheckout) return;

    setCheckoutErrors({});
    if (saspaySubMode === 'softpay' && !saspayPhone.trim()) {
      setCheckoutErrors({ saspayPhone: 'Veuillez saisir votre numéro Mobile Money (ex: +2250700000000).' });
      return;
    }
    if (saspaySubMode === 'softpay' && saspayNetwork === 'orange_ci' && saspayOtp.trim().length < 4) {
      setCheckoutErrors({
        saspayOtp: 'Composez #144*82# sur votre téléphone Orange Money CI puis saisissez le code OTP reçu.',
      });
      return;
    }

    setActionLoading(true);
    try {
      const payload: Record<string, any> = {
        planId: selectedPlanForCheckout.id,
        billingCycle,
        mode: saspaySubMode,
      };

      if (saspaySubMode === 'softpay') {
        payload.country = saspayCountry;
        payload.network = saspayNetwork;
        payload.phone = saspayPhone.trim();
        if (saspayNetwork === 'orange_ci' && saspayOtp.trim()) {
          payload.otp = saspayOtp.trim();
        }
      } else if (typeof window !== 'undefined') {
        payload.returnUrl = `${window.location.origin}/subscription`;
      }

      const res: any = await api.post('/subscriptions/saspay/initiate', payload);
      const data = res?.data || res;

      if (saspaySubMode === 'checkout' && data?.checkoutUrl) {
        showFormSuccess('Redirection vers la page de paiement sécurisée SasPay...');
        window.location.href = data.checkoutUrl;
        return;
      }

      // Mode Softpay (Push direct Mobile Money ou lien Wave CI)
      setPendingSaspayRef(data?.paymentReference || null);
      setPendingSaspayCheckoutUrl(data?.checkoutUrl || null);
      setSaspayInstructions(
        data?.instructions ||
          (data?.checkoutUrl
            ? 'Cliquez sur le bouton ci-dessous pour finaliser le paiement dans Wave / SasPay, puis cliquez sur « Vérifier le paiement ».'
            : 'Demande de paiement envoyée sur votre téléphone. Validez la notification Mobile Money, puis cliquez sur « Vérifier le paiement ».')
      );
      if (data?.checkoutUrl && typeof window !== 'undefined') {
        window.open(data.checkoutUrl, '_blank', 'noopener,noreferrer');
      }
      showFormSuccess('Notification de paiement envoyée via SasPay !');
      loadData();
    } catch (err) {
      const res = handleFormError(err, 'Erreur lors de l’initiation du paiement SasPay.');
      if (res.fieldErrors) setCheckoutErrors(res.fieldErrors);
    } finally {
      setActionLoading(false);
    }
  };

  // Submit Payment Declaration
  const handleDeclareSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlanForCheckout) return;

    setCheckoutErrors({});
    if (!transactionNumber.trim()) {
      setCheckoutErrors({ transactionNumber: 'Veuillez saisir la référence ou le numéro de transaction.' });
      return;
    }

    setActionLoading(true);
    try {
      const paymentData = await api.post('/subscriptions/pay', {
        planId: selectedPlanForCheckout.id,
        billingCycle,
        paymentMethod,
        transactionNumber: transactionNumber.trim(),
        paymentDate: paymentDate ? new Date(paymentDate).toISOString() : new Date().toISOString(),
      });

      if (proofFile && paymentData.id) {
        const formData = new FormData();
        formData.append('file', proofFile);
        await api.upload(`/subscriptions/payments/${paymentData.id}/proof`, formData);
      }

      showFormSuccess('Preuve de règlement transmise avec succès ! Votre abonnement sera activé dès validation par le super-administrateur.');
      setShowCheckoutModal(false);
      setSelectedPlanForCheckout(null);
      loadData();
    } catch (err) {
      const res = handleFormError(err, 'Erreur lors de la déclaration du règlement d’abonnement.');
      if (res.fieldErrors) setCheckoutErrors(res.fieldErrors);
    } finally {
      setActionLoading(false);
    }
  };

  // Download Full Data Backup (JSON)
  const handleDownloadBackup = async () => {
    setIsExporting(true);
    try {
      const token = localStorage.getItem('accessToken');
      const baseUrl = api.baseUrl;
      const res = await fetch(`${baseUrl}/subscriptions/export-data`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error('Impossible de générer l’archive de sauvegarde.');
      }

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `naforo-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(downloadUrl);
      document.body.removeChild(a);

      showFormSuccess('Sauvegarde intégrale de vos données téléchargée avec succès (Format JSON certifié).');
    } catch (err: any) {
      handleFormError(err, 'Erreur lors du téléchargement de la sauvegarde.');
    } finally {
      setIsExporting(false);
    }
  };

  // Calculations for agency comparison (dynamically aligned with Pro quarterly plan price × 4 - 20%)
  const proPlanFromApi = plans.find((p) => (p.code || '').toLowerCase() === 'pro');
  const proQuarterlyBase = Number(proPlanFromApi?.priceMonthlyXof || 34900);
  const proDiscount = Number(proPlanFromApi?.yearlyDiscountPercent ?? 20);
  const totalMonthlyRent = calcPropertyCount * calcAvgRent;
  const agencyMonthlyCost = totalMonthlyRent * 0.08; // 8% frais de gestion moyen
  const agencyYearlyCost = agencyMonthlyCost * 12;
  const naforoYearlyCost = Math.round(proQuarterlyBase * 4 * (1 - proDiscount / 100)); // 4 trimestres - remise annuelle
  const yearlySavings = Math.max(0, agencyYearlyCost - naforoYearlyCost);

  const remainingDays = mySub?.daysRemaining !== undefined ? mySub.daysRemaining : 0;
  const isExpired = mySub?.isExpired;
  const activePlanName = mySub?.planName || 'Starter';

  // Consumed time progress
  const timeProgress = useMemo(() => {
    if (!mySub?.startDate || !mySub?.endDate) return 0;
    const start = new Date(mySub.startDate).getTime();
    const end = new Date(mySub.endDate).getTime();
    const now = new Date().getTime();
    if (now >= end) return 100;
    if (now <= start) return 0;
    return Math.min(Math.round(((now - start) / (end - start)) * 100), 100);
  }, [mySub]);

  if (loading) {
    return (
      <Layout>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', color: 'var(--text-muted)' }}>
          Chargement de votre abonnement et des forfaits...
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

        {/* 1. Header SaaS */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '12px',
              backgroundColor: 'rgba(1, 62, 55, 0.08)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Gem size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '1.75rem', fontWeight: 700, margin: 0 }}>
                  Abonnement & Facturation
                </h1>
                <span style={{
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  backgroundColor: mySub?.isSuspended ? 'var(--danger-light)' : mySub?.hasPendingPayment ? '#eff6ff' : 'var(--success-light)',
                  color: mySub?.isSuspended ? 'var(--danger)' : mySub?.hasPendingPayment ? '#1d4ed8' : 'var(--success)'
                }}>
                  {mySub?.isSuspended
                    ? 'Mode lecture seule'
                    : mySub?.hasPendingPayment
                    ? 'Validation en cours'
                    : `Forfait ${activePlanName} actif`}
                </span>
              </div>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                Gérez votre souscription logicielle, surveillez vos quotas et téléchargez vos archives
              </p>
            </div>
          </div>

          {/* Action CTAs */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              onClick={handleDownloadBackup}
              disabled={isExporting}
              className="btn btn-secondary"
              style={{ gap: '8px', fontSize: '0.8125rem' }}
              title="Exporter l'ensemble de vos données au format JSON"
            >
              <Download size={15} />
              {isExporting ? 'Export en cours...' : 'Sauvegarde RGPD'}
            </button>

            <button
              onClick={() => setActiveTab('plans')}
              className="btn btn-primary"
              style={{ gap: '8px', fontSize: '0.8125rem' }}
            >
              <Zap size={15} />
              Changer de forfait
            </button>
          </div>
        </div>

        {/* Bannière statut retour paiement SasPay */}
        {saspayReturnBanner && (
          <div
            className="card"
            style={{
              padding: '16px 20px',
              backgroundColor:
                saspayReturnBanner.type === 'success'
                  ? '#f0fdf4'
                  : saspayReturnBanner.type === 'error'
                  ? '#fef2f2'
                  : '#eff6ff',
              borderColor:
                saspayReturnBanner.type === 'success'
                  ? '#bbf7d0'
                  : saspayReturnBanner.type === 'error'
                  ? '#fecaca'
                  : '#bfdbfe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '14px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {saspayReturnBanner.type === 'success' ? (
                <CheckCircle2 size={20} color="#16a34a" />
              ) : saspayReturnBanner.type === 'error' ? (
                <AlertCircle size={20} color="#dc2626" />
              ) : (
                <Clock size={20} color="#2563eb" />
              )}
              <div>
                <div style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a' }}>
                  {saspayReturnBanner.type === 'success'
                    ? 'Paiement SasPay confirmé'
                    : saspayReturnBanner.type === 'error'
                    ? 'Paiement SasPay non abouti'
                    : 'Vérification SasPay en cours'}
                  {saspayReturnBanner.reference ? ` (${saspayReturnBanner.reference})` : ''}
                </div>
                <div style={{ fontSize: '0.8125rem', color: '#475569', marginTop: '2px' }}>
                  {saspayReturnBanner.message}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {saspayReturnBanner.type === 'pending' && saspayReturnBanner.reference && (
                <button
                  type="button"
                  onClick={() => handleVerifySaspay(saspayReturnBanner.reference!)}
                  disabled={verifyingSaspayRef === saspayReturnBanner.reference}
                  className="btn btn-primary"
                  style={{ padding: '7px 12px', fontSize: '0.78rem', gap: '6px' }}
                >
                  <RefreshCw size={14} className={verifyingSaspayRef ? 'animate-spin' : ''} />
                  {verifyingSaspayRef ? 'Vérification...' : 'Vérifier maintenant'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSaspayReturnBanner(null)}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
                aria-label="Fermer la bannière"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {/* 2. Critical Alert Banners (Sans bordure gauche colorée) */}

        {/* ALERTE A1: Fin de période d'essai Starter (3 mois) */}
        {mySub?.isStarterTrialExpired && (
          <div className="card" style={{
            backgroundColor: '#fffbeb',
            borderColor: '#fde68a',
            padding: '22px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '16px'
          }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
              color: '#B45309',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 4px 10px rgba(217, 119, 6, 0.15)'
            }}>
              <Sparkles size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#92400e', margin: 0 }}>
                  Période d'essai Starter terminée
                </h3>
                <span style={{ backgroundColor: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D', padding: '2px 8px', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 700 }}>
                  Offre Starter · 3 mois
                </span>
                <span className="badge badge-warning">Mode consultation</span>
              </div>
              <p style={{ fontSize: '0.875rem', color: '#78350f', margin: '0 0 14px 0', lineHeight: 1.55 }}>
                Vos 3 mois d’évaluation gratuite du forfait Starter sont arrivés à échéance. Vos lots, biens, locataires, baux et quittances restent soigneusement sauvegardés et consultables. Pour réactiver l'émission de quittances et la création de nouveaux éléments, souscrivez à une formule d'abonnement ou contactez notre équipe.
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  onClick={() => setActiveTab('plans')}
                  className="btn btn-primary"
                  style={{ fontSize: '0.8125rem', padding: '8px 16px', gap: '6px' }}
                >
                  <Zap size={14} /> Découvrir les offres &amp; S'abonner
                </button>
                <button
                  onClick={() => setShowStarterContact(!showStarterContact)}
                  className="btn btn-secondary"
                  style={{ fontSize: '0.8125rem', padding: '8px 14px', gap: '6px', borderColor: '#fde68a' }}
                >
                  <Headphones size={14} /> {showStarterContact ? 'Masquer le contact' : 'Contacter les Administrateurs'}
                </button>
                <button
                  onClick={handleDownloadBackup}
                  disabled={isExporting}
                  className="btn btn-secondary"
                  style={{ fontSize: '0.8125rem', padding: '8px 14px', gap: '6px' }}
                >
                  <Download size={14} /> Exporter mes données
                </button>
              </div>

              {showStarterContact && (
                <div style={{
                  marginTop: '14px',
                  padding: '14px',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #fde68a',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#92400e' }}>
                    Assistance et conseils pour le choix de votre offre Naforo :
                  </div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <a
                      href="https://wa.me/2250700000000?text=Bonjour%2C%20ma%20p%C3%A9riode%20d%27essai%20Starter%20sur%20Naforo%20est%20termin%C3%A9e%20et%20je%20souhaite%20m%27abonner"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn"
                      style={{ backgroundColor: '#dcfce7', color: '#15803d', border: '1px solid #86efac', fontSize: '0.8rem', padding: '6px 12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <MessageSquare size={14} /> WhatsApp direct (+225 07 00 00 00 00)
                    </a>
                    <a
                      href="tel:+2250700000000"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.8rem', padding: '6px 12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Phone size={14} /> Appeler le support
                    </a>
                    <a
                      href="mailto:contact@naforo.company?subject=Demande%20d%27abonnement%20Naforo"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.8rem', padding: '6px 12px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Mail size={14} /> contact@naforo.company
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ALERTE A2: Compte Suspendu pour forfait payant */}
        {mySub?.isSuspended && !mySub?.isStarterTrialExpired && (
          <div className="card" style={{
            backgroundColor: '#fff5f5',
            borderColor: '#fca5a5',
            padding: '20px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '16px'
          }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: 'var(--danger)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <AlertOctagon size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#991b1b', margin: 0 }}>
                  Compte Suspendu — Accès Restreint en Mode Lecture Seule
                </h3>
                <span className="badge badge-danger">Écritures bloquées</span>
              </div>
              <p style={{ fontSize: '0.875rem', color: '#7f1d1d', margin: '0 0 12px 0', lineHeight: 1.5 }}>
                {mySub?.suspensionReason || 'Votre abonnement a expiré. Vous pouvez consulter vos informations mais les actions d’ajout et de modification sont temporairement suspendues.'}
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  onClick={() => setActiveTab('plans')}
                  className="btn btn-danger"
                  style={{ fontSize: '0.8125rem', padding: '8px 14px', gap: '6px' }}
                >
                  <Zap size={14} /> Régulariser mon abonnement
                </button>
                <button
                  onClick={handleDownloadBackup}
                  disabled={isExporting}
                  className="btn btn-secondary"
                  style={{ fontSize: '0.8125rem', padding: '8px 14px', gap: '6px', borderColor: '#fca5a5' }}
                >
                  <Download size={14} /> Sauvegarder mes données
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ALERTE B: Preuve soumise en attente de validation */}
        {mySub?.hasPendingPayment && (
          <div className="card" style={{
            backgroundColor: '#eff6ff',
            borderColor: '#bfdbfe',
            padding: '18px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '16px'
          }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: '#2563eb',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Clock size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#1e40af', margin: 0 }}>
                  Paiement de Réabonnement en Cours de Validation
                </h3>
                {mySub.pendingPayment?.paymentReference && (
                  <span style={{ backgroundColor: '#dbeafe', color: '#1d4ed8', padding: '2px 8px', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 700 }}>
                    {mySub.pendingPayment.paymentReference}
                  </span>
                )}
              </div>
              <p style={{ fontSize: '0.85rem', color: '#1e3a8a', margin: 0, lineHeight: 1.5 }}>
                Votre déclaration de versement pour le forfait <strong>{mySub.pendingPayment?.targetPlanName || 'Sélectionné'}</strong> ({formatFcfa(mySub.pendingPayment?.amountXof)}) a bien été transmise. Votre accès sera renouvelé automatiquement dès validation par le super-administrateur.
              </p>
            </div>
          </div>
        )}

        {/* ALERTE C: Période de grâce 90 jours */}
        {mySub?.remainingGraceDays !== null && mySub?.remainingGraceDays !== undefined && (
          <div className="card" style={{
            backgroundColor: '#fffbeb',
            borderColor: '#fde68a',
            padding: '18px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '16px'
          }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: '#d97706',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <ShieldAlert size={22} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#92400e', margin: 0 }}>
                  Période de Rétention & Sauvegarde (90 Jours de Grâce)
                </h3>
                <span className="badge badge-warning">{mySub.remainingGraceDays} jour(s) restant(s)</span>
              </div>
              <p style={{ fontSize: '0.85rem', color: '#78350f', margin: '0 0 10px 0', lineHeight: 1.5 }}>
                {mySub?.deactivationReason || 'Vos données sont sécurisées dans notre coffre-fort pour encore 90 jours avant purge définitive.'}
              </p>
              <button
                onClick={handleDownloadBackup}
                disabled={isExporting}
                className="btn btn-secondary"
                style={{ fontSize: '0.75rem', padding: '6px 12px', gap: '6px', borderColor: '#fde68a' }}
              >
                <Download size={13} /> Télécharger mon archive complète (JSON)
              </button>
            </div>
          </div>
        )}

        {/* 3. Navigation Tabs */}
        <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '4px', overflowX: 'auto' }}>
          {[
            { id: 'overview', label: 'Vue d’ensemble & Quotas', icon: Layers },
            { id: 'plans', label: 'Forfaits & Mise à niveau', icon: Zap },
            { id: 'invoices', label: 'Historique des Factures', icon: FileText, count: paymentHistory.length },
            { id: 'data', label: 'Sauvegarde & Rétention RGPD', icon: Database },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                style={{
                  padding: '10px 18px',
                  fontSize: '0.875rem',
                  fontWeight: isCurrent ? 700 : 500,
                  color: isCurrent ? 'var(--primary)' : 'var(--text-muted)',
                  backgroundColor: isCurrent ? 'rgba(1, 62, 55, 0.06)' : 'transparent',
                  border: 'none',
                  borderBottom: isCurrent ? '2px solid var(--primary)' : '2px solid transparent',
                  borderRadius: '6px 6px 0 0',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease'
                }}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span style={{
                    padding: '2px 6px',
                    borderRadius: '9999px',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    backgroundColor: isCurrent ? 'var(--primary)' : '#e2e8f0',
                    color: isCurrent ? '#ffffff' : '#475569'
                  }}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 4. Tab 1: VUE D’ENSEMBLE & QUOTAS */}
        {activeTab === 'overview' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

            {/* A. Status Overview Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>

              {/* Card 1: Forfait Actuel */}
              <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    FORFAIT ACTUEL
                  </span>
                  <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: 'rgba(1, 62, 55, 0.08)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Gem size={14} />
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: 'var(--text)' }}>
                    {activePlanName}
                  </h3>
                  <span style={{ fontSize: '0.8125rem', color: isExpired ? 'var(--danger)' : remainingDays <= 7 ? 'var(--warning)' : 'var(--success)', fontWeight: 600 }}>
                    {isExpired ? 'Abonnement expiré' : `Reste ${remainingDays} jour${remainingDays > 1 ? 's' : ''}`}
                  </span>
                </div>

                {/* Progress bar */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '9999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${timeProgress}%`,
                        height: '100%',
                        backgroundColor: isExpired ? 'var(--danger)' : remainingDays <= 7 ? 'var(--warning)' : 'var(--primary)',
                        transition: 'width 0.3s ease'
                      }}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    <span>Début : {mySub?.startDate ? new Date(mySub.startDate).toLocaleDateString('fr-FR') : 'N/A'}</span>
                    <span>Échéance : {mySub?.endDate ? new Date(mySub.endDate).toLocaleDateString('fr-FR') : 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* Card 2: Quota Lots (Immeubles / Résidences) */}
              <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    QUOTA LOTS (IMMEUBLES / RÉSIDENCES)
                  </span>
                  <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Layers size={14} />
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: 'var(--text)' }}>
                    {mySub?.quotas?.lots?.used || 0} <span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {(mySub?.quotas?.lots?.max || 1) >= 9999 ? 'Illimité' : `${mySub?.quotas?.lots?.max || 1} lot(s)`}</span>
                  </h3>
                  <span style={{ fontSize: '0.8125rem', color: mySub?.quotas?.lots?.reached ? 'var(--danger)' : 'var(--text-muted)' }}>
                    {mySub?.quotas?.lots?.reached ? 'Quota maximal de lots atteint' : (mySub?.quotas?.lots?.max || 1) >= 9999 ? 'Lots illimités' : `${Math.max(0, (mySub?.quotas?.lots?.max || 1) - (mySub?.quotas?.lots?.used || 0))} lot(s) disponible(s)`}
                  </span>
                </div>

                <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '9999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.round(((mySub?.quotas?.lots?.used || 0) / (mySub?.quotas?.lots?.max || 1)) * 100))}%`,
                      height: '100%',
                      backgroundColor: mySub?.quotas?.lots?.reached ? 'var(--danger)' : '#d97706',
                      transition: 'width 0.3s ease'
                    }}
                  />
                </div>
              </div>

              {/* Card 3: Quota Biens Immobiliers */}
              <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    QUOTA BIENS IMMOBILIERS (UNITÉS)
                  </span>
                  <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Building size={14} />
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: 'var(--text)' }}>
                    {mySub?.quotas?.properties?.used || 0} <span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {(mySub?.quotas?.properties?.max || 2) >= 9999 ? 'Illimité' : `${mySub?.quotas?.properties?.max || 2} biens`}</span>
                  </h3>
                  <span style={{ fontSize: '0.8125rem', color: (mySub?.quotas?.properties?.used || 0) >= (mySub?.quotas?.properties?.max || 2) ? 'var(--danger)' : 'var(--text-muted)' }}>
                    {(mySub?.quotas?.properties?.used || 0) >= (mySub?.quotas?.properties?.max || 2) ? 'Quota maximal atteint' : (mySub?.quotas?.properties?.max || 2) >= 9999 ? 'Biens illimités' : `${Math.max(0, (mySub?.quotas?.properties?.max || 2) - (mySub?.quotas?.properties?.used || 0))} place(s) disponible(s)`}
                  </span>
                </div>

                <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '9999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.round(((mySub?.quotas?.properties?.used || 0) / (mySub?.quotas?.properties?.max || 2)) * 100))}%`,
                      height: '100%',
                      backgroundColor: (mySub?.quotas?.properties?.used || 0) >= (mySub?.quotas?.properties?.max || 2) ? 'var(--danger)' : 'var(--primary)',
                      transition: 'width 0.3s ease'
                    }}
                  />
                </div>
              </div>

              {/* Card 4: Quota Locataires */}
              <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    QUOTA LOCATAIRES ACTIFS
                  </span>
                  <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#f1f5f9', color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Users size={14} />
                  </div>
                </div>

                <div>
                  <h3 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: 'var(--text)' }}>
                    {mySub?.quotas?.tenants?.used || 0} <span style={{ fontSize: '1rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ {(mySub?.quotas?.tenants?.max || 2) >= 9999 ? 'Illimité' : `${mySub?.quotas?.tenants?.max || 2} locataires`}</span>
                  </h3>
                  <span style={{ fontSize: '0.8125rem', color: (mySub?.quotas?.tenants?.used || 0) >= (mySub?.quotas?.tenants?.max || 2) ? 'var(--danger)' : 'var(--text-muted)' }}>
                    {(mySub?.quotas?.tenants?.used || 0) >= (mySub?.quotas?.tenants?.max || 2) ? 'Quota maximal atteint' : (mySub?.quotas?.tenants?.max || 2) >= 9999 ? 'Locataires illimités' : `${Math.max(0, (mySub?.quotas?.tenants?.max || 2) - (mySub?.quotas?.tenants?.used || 0))} place(s) disponible(s)`}
                  </span>
                </div>

                <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '9999px', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.round(((mySub?.quotas?.tenants?.used || 0) / (mySub?.quotas?.tenants?.max || 2)) * 100))}%`,
                      height: '100%',
                      backgroundColor: (mySub?.quotas?.tenants?.used || 0) >= (mySub?.quotas?.tenants?.max || 2) ? 'var(--danger)' : 'var(--success)',
                      transition: 'width 0.3s ease'
                    }}
                  />
                </div>
              </div>

            </div>

            {/* B. Calculateur d'Économie Interactif vs Agence */}
            <div className="card" style={{
              backgroundColor: '#013E37',
              color: '#ffffff',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '20px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'rgba(255, 239, 179, 0.15)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Calculator size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#ffffff' }}>
                    Calculateur d’Économies vs Agence Traditionnelle (8% à 10%)
                  </h3>
                  <p style={{ fontSize: '0.8125rem', color: '#94a3b8', margin: '2px 0 0 0' }}>
                    Estimez votre gain net annuel en utilisant Naforo plutôt qu’un mandat d’agence coûteux
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', alignItems: 'center' }}>
                {/* Sliders */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: '6px' }}>
                      <span style={{ color: '#cbd5e1' }}>Nombre de logements gérés :</span>
                      <strong style={{ color: 'var(--accent)' }}>{calcPropertyCount} bien(s)</strong>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="30"
                      value={calcPropertyCount}
                      onChange={(e) => setCalcPropertyCount(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--accent)' }}
                    />
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', marginBottom: '6px' }}>
                      <span style={{ color: '#cbd5e1' }}>Loyer mensuel moyen :</span>
                      <strong style={{ color: 'var(--accent)' }}>{formatFcfa(calcAvgRent)}</strong>
                    </div>
                    <input
                      type="range"
                      min="50000"
                      max="1500000"
                      step="25000"
                      value={calcAvgRent}
                      onChange={(e) => setCalcAvgRent(Number(e.target.value))}
                      style={{ width: '100%', accentColor: 'var(--accent)' }}
                    />
                  </div>
                </div>

                {/* Comparison Card */}
                <div style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.06)',
                  borderRadius: '12px',
                  padding: '18px',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem' }}>
                    <span style={{ color: '#94a3b8' }}>Honoraires Agence (8% / an) :</span>
                    <span style={{ color: '#f87171', fontWeight: 600 }}>{formatFcfa(agencyYearlyCost)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '8px' }}>
                    <span style={{ color: '#94a3b8' }}>Abonnement Naforo Pro (Annuel) :</span>
                    <span style={{ color: '#38bdf8', fontWeight: 600 }}>{formatFcfa(naforoYearlyCost)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px' }}>
                    <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#ffffff' }}>Économie Nette :</span>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#4ade80' }}>
                      + {formatFcfa(yearlySavings)} / an
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* 5. Tab 2: FORFAITS & MISE À NIVEAU (PRICING TIERS) */}
        {activeTab === 'plans' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>

            {/* Billing Cycle Toggle */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
              <div style={{
                display: 'inline-flex',
                backgroundColor: '#f1f5f9',
                padding: '4px',
                borderRadius: '12px',
                border: '1px solid var(--border)'
              }}>
                <button
                  type="button"
                  onClick={() => setBillingCycle('quarterly')}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: billingCycle === 'quarterly' ? 'var(--primary)' : 'transparent',
                    color: billingCycle === 'quarterly' ? '#ffffff' : 'var(--text-muted)',
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  Facturation Trimestrielle (3 mois)
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('yearly')}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: billingCycle === 'yearly' ? 'var(--primary)' : 'transparent',
                    color: billingCycle === 'yearly' ? '#ffffff' : 'var(--text-muted)',
                    fontSize: '0.8125rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <span>Facturation Annuelle (12 mois)</span>
                  <span style={{ backgroundColor: 'var(--success)', color: '#ffffff', fontSize: '0.6875rem', padding: '2px 6px', borderRadius: '9999px', fontWeight: 800 }}>
                    -20% Remise
                  </span>
                </button>
              </div>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {billingCycle === 'yearly'
                  ? 'Économisez 20% sur 4 trimestres (12 mois complets) !'
                  : 'Renouvellement souple tous les 3 mois (90 jours d’accès).'}
              </span>
            </div>

            {/* Plans Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '20px',
              alignItems: 'stretch'
            }}>
              {plans.map((plan) => {
                const isCurrentPlan = mySub?.planCode === plan.code;
                const isRecommended = plan.isRecommended || plan.code === 'pro';
                const price = calculatePlanPrice(plan, billingCycle);
                const features = getPlanFeatures(plan);
                const extQuotas = getPlanExtendedQuotaSummary(plan);

                return (
                  <div
                    key={plan.id}
                    className="card"
                    style={{
                      padding: '24px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      backgroundColor: '#ffffff',
                      border: isRecommended ? '2px solid var(--primary)' : '1px solid var(--border)',
                      position: 'relative',
                      boxShadow: isRecommended ? '0 8px 24px rgba(1, 62, 55, 0.1)' : 'var(--shadow-sm)'
                    }}
                  >
                    {isRecommended && (
                      <div style={{
                        position: 'absolute',
                        top: '-12px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        backgroundColor: 'var(--primary)',
                        color: '#ffffff',
                        fontSize: '0.6875rem',
                        fontWeight: 800,
                        padding: '3px 12px',
                        borderRadius: '9999px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.5px'
                      }}>
                        ⭐ Recommandé
                      </div>
                    )}

                    <div>
                      {/* Plan Header */}
                      <div style={{ marginBottom: '14px' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                          {plan.code?.toUpperCase() || 'FORFAIT'}
                        </span>
                        <h3 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '2px 0 6px 0', color: 'var(--text)' }}>
                          {plan.name}
                        </h3>
                        <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', minHeight: '38px', margin: 0 }}>
                          {plan.description || `Gestion locative optimale jusqu’à ${plan.maxProperties} biens.`}
                        </p>
                      </div>

                      {/* Price */}
                      <div style={{ marginBottom: '18px', paddingBottom: '16px', borderBottom: '1px solid #f1f5f9' }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                          <span style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text)' }}>
                            {formatFcfa(price)}
                          </span>
                          <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                            {Number(plan.priceMonthlyXof) === 0
                              ? '/ 3 mois d’essai'
                              : billingCycle === 'yearly'
                              ? '/ an (12 mois)'
                              : '/ 3 mois'}
                          </span>
                        </div>
                        {billingCycle === 'yearly' && Number(plan.priceMonthlyXof) > 0 && (
                          <span style={{ fontSize: '0.75rem', color: 'var(--success)', fontWeight: 600 }}>
                            Soit {formatFcfa(Math.round(price / 4))} / 3 mois (-{Number(plan.yearlyDiscountPercent ?? 20)}%)
                          </span>
                        )}
                      </div>

                      {/* Features List */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.8125rem', marginBottom: '24px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                          <span><strong>{(plan.maxLots ?? 1) >= 9999 ? 'Lots (immeubles) illimités' : `Jusqu’à ${plan.maxLots ?? 1} lot(s)`}</strong> (immeubles / résidences)</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                          <span><strong>{plan.maxProperties >= 9999 ? 'Biens locatifs illimités' : `Jusqu’à ${plan.maxProperties} biens`}</strong> immobiliers</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                          <span><strong>{plan.maxTenants >= 9999 ? 'Locataires illimités' : `Jusqu’à ${plan.maxTenants} locataires`}</strong> actifs</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                          <span><strong>{extQuotas.maxStaff >= 9999 ? 'Collaborateurs illimités' : extQuotas.maxStaff === 1 ? '1 compte titulaire' : `Jusqu’à ${extQuotas.maxStaff} collaborateurs`}</strong> (équipe)</span>
                        </div>
                        {extQuotas.maxWhatsappMonthly > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                            <span><strong>{extQuotas.maxWhatsappMonthly >= 9999 ? 'Relances WhatsApp illimitées' : `${extQuotas.maxWhatsappMonthly} relances WhatsApp / mois`}</strong></span>
                          </div>
                        )}
                        {extQuotas.maxLandlords > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                            <span><strong>{extQuotas.maxLandlords >= 9999 ? 'Bailleurs mandants illimités' : `Jusqu’à ${extQuotas.maxLandlords} bailleurs mandants`}</strong> (CRG)</span>
                          </div>
                        )}
                        {features.map((feat: string, fIdx: number) => (
                          <div key={fIdx} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Check size={16} color="var(--success)" style={{ flexShrink: 0 }} />
                            <span>{formatFeatureLabel(feat)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div>
                      {isCurrentPlan ? (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ width: '100%', opacity: 0.7, cursor: 'default' }}
                          disabled
                        >
                          ✓ Forfait actuel
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenCheckout(plan)}
                          className={isRecommended ? 'btn btn-primary' : 'btn btn-secondary'}
                          style={{ width: '100%', padding: '12px', fontWeight: 700 }}
                        >
                          Choisir {plan.name}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

          </div>
        )}

        {/* 6. Tab 3: HISTORIQUE DES FACTURES */}
        {activeTab === 'invoices' && (
          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <div style={{ padding: '18px 20px', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>
                Historique des Factures de Souscription
              </h3>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Consultez et téléchargez les factures acquittées de votre abonnement Naforo
              </span>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '650px' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border)' }}>
                  <th style={{ padding: '12px 20px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>RÉFÉRENCE & DATE</th>
                  <th style={{ padding: '12px 20px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>FORFAIT & CYCLE</th>
                  <th style={{ padding: '12px 20px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>MONTANT</th>
                  <th style={{ padding: '12px 20px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)' }}>STATUT</th>
                  <th style={{ padding: '12px 20px', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', textAlign: 'right' }}>FACTURE PDF</th>
                </tr>
              </thead>
              <tbody>
                {paymentHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                      Aucune facture d’abonnement enregistrée pour le moment.
                    </td>
                  </tr>
                ) : (
                  paymentHistory.map((p) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '14px 20px', fontSize: '0.875rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{p.paymentReference}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {new Date(p.paymentDate || p.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                      </td>
                      <td style={{ padding: '14px 20px', fontSize: '0.875rem' }}>
                        <span>{p.subscription?.plan?.name || 'Abonnement'}</span>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          {p.billingCycle === 'yearly' ? 'Annuel (12 mois · -20%)' : 'Trimestriel (3 mois)'}
                        </div>
                      </td>
                      <td style={{ padding: '14px 20px', fontSize: '0.9375rem', fontWeight: 700 }}>
                        {formatFcfa(Number(p.amountXof))}
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        {p.status === 'validated' ? (
                          <span className="badge badge-success" style={{ gap: '4px' }}>
                            <CheckCircle2 size={12} /> Validé
                          </span>
                        ) : p.status === 'pending' ? (
                          <span className="badge badge-warning" style={{ gap: '4px' }}>
                            <Clock size={12} /> En cours
                          </span>
                        ) : (
                          <span className="badge badge-danger">Rejeté</span>
                        )}
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                        {p.pdfUrl ? (
                          <a
                            href={api.getFileUrl(p.pdfUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary"
                            style={{ padding: '6px 10px', fontSize: '0.75rem', gap: '4px' }}
                          >
                            <Download size={13} />
                            Facture PDF
                          </a>
                        ) : p.status === 'pending' && p.paymentMethod === 'saspay' ? (
                          <button
                            type="button"
                            onClick={() => handleVerifySaspay(p.paymentReference)}
                            disabled={verifyingSaspayRef === p.paymentReference}
                            className="btn btn-primary"
                            style={{ padding: '6px 10px', fontSize: '0.75rem', gap: '5px' }}
                          >
                            <RefreshCw size={13} className={verifyingSaspayRef === p.paymentReference ? 'animate-spin' : ''} />
                            {verifyingSaspayRef === p.paymentReference ? 'Vérif...' : 'Vérifier SasPay'}
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>En attente</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 7. Tab 4: SAUVEGARDE & RÉTENTION RGPD */}
        {activeTab === 'data' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div className="card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: '#e0f2fe', color: '#0369a1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Database size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0 }}>
                      Souveraineté des Données & Export Intégral (RGPD)
                    </h3>
                    <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                      Vos données vous appartiennent. Téléchargez à tout moment une sauvegarde complète.
                    </p>
                  </div>
                </div>

                <button
                  onClick={handleDownloadBackup}
                  disabled={isExporting}
                  className="btn btn-primary"
                  style={{ gap: '8px' }}
                >
                  <Download size={16} />
                  {isExporting ? 'Génération...' : 'Télécharger l’archive JSON'}
                </button>
              </div>

              <div style={{
                backgroundColor: '#f8fafc',
                borderRadius: 'var(--radius)',
                padding: '16px',
                border: '1px solid var(--border)',
                fontSize: '0.8125rem',
                color: 'var(--text-muted)',
                lineHeight: 1.6
              }}>
                <strong style={{ color: 'var(--text)' }}>📌 Politique de Sécurité & Rétention des Données Naforo :</strong>
                <ul style={{ margin: '8px 0 0 16px', padding: 0 }}>
                  <li><strong>Périmètre de l’export :</strong> L’archive JSON téléchargeable comprend la totalité de votre organisation : biens immobiliers, locataires, contrats de bail, échéances, factures, encaissements, quittances et journal comptable.</li>
                  <li><strong>Période de grâce de 90 jours :</strong> En cas de non-renouvellement de votre abonnement, votre compte passe d’abord en mode lecture seule (5 jours), puis est désactivé. Vos données demeurent intégralement conservées et sauvegardées pendant 90 jours avant toute suppression définitive.</li>
                  <li><strong>Chiffrement & Sauvegardes continues :</strong> Vos données sont sauvegardées quotidiennement dans nos bases de données PostgreSQL sécurisées avec réplication continue.</li>
                </ul>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* MODAL CHECKOUT — SASPAY INSTANTANÉ & DÉCLARATION MANUELLE */}
      {showCheckoutModal && selectedPlanForCheckout && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', overflowY: 'auto' }}>
          <div className="card" style={{ maxWidth: '560px', width: '100%', padding: '24px', backgroundColor: '#ffffff', border: '1px solid var(--border)', maxHeight: '92vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: 'rgba(1, 62, 55, 0.08)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Gem size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.125rem', fontWeight: 700, margin: 0 }}>
                    Souscription au Forfait {selectedPlanForCheckout.name}
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Paiement instantané SasPay ou déclaration manuelle
                  </span>
                </div>
              </div>
              <button
                onClick={() => setShowCheckoutModal(false)}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Price Summary Banner */}
            <div style={{
              backgroundColor: '#f8fafc',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '14px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '16px',
              gap: '12px',
              flexWrap: 'wrap',
            }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  CYCLE : {billingCycle === 'yearly'
                    ? `ANNUEL (12 MOIS, -${Number(selectedPlanForCheckout.yearlyDiscountPercent ?? 20)}%)`
                    : 'TRIMESTRIEL (3 MOIS / 90 JOURS)'}
                </span>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)' }}>
                  {formatFcfa(calculatePlanPrice(selectedPlanForCheckout, billingCycle))}
                </div>
              </div>
              <span style={{ fontSize: '0.75rem', backgroundColor: '#e2e8f0', padding: '4px 8px', borderRadius: '4px', fontWeight: 600 }}>
                {selectedPlanForCheckout.maxProperties >= 9999 ? 'Lots & Biens illimités' : `Jusqu’à ${selectedPlanForCheckout.maxLots ?? 5} lots · ${selectedPlanForCheckout.maxProperties} biens`}
              </span>
            </div>

            {/* Mode Switcher: SasPay Instant vs Manual Proof */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '6px',
              backgroundColor: '#f1f5f9',
              padding: '4px',
              borderRadius: '10px',
              marginBottom: '16px',
            }}>
              <button
                type="button"
                onClick={() => setCheckoutTab('saspay')}
                style={{
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: checkoutTab === 'saspay' ? '#013E37' : 'transparent',
                  color: checkoutTab === 'saspay' ? '#ffffff' : '#475569',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Zap size={14} />
                Paiement SasPay
              </button>
              <button
                type="button"
                onClick={() => setCheckoutTab('manual')}
                style={{
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: checkoutTab === 'manual' ? '#013E37' : 'transparent',
                  color: checkoutTab === 'manual' ? '#ffffff' : '#475569',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <Upload size={14} />
                Déclaration manuelle
              </button>
            </div>

            {checkoutTab === 'saspay' ? (
              <form onSubmit={handleInitiateSaspay} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Statut passerelle SasPay */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  backgroundColor: saspayConfig.configured ? '#f0fdf4' : '#fffbeb',
                  border: `1px solid ${saspayConfig.configured ? '#bbf7d0' : '#fde68a'}`,
                  fontSize: '0.76rem',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: saspayConfig.configured ? '#166534' : '#92400e', fontWeight: 600 }}>
                    <ShieldCheck size={15} />
                    <span>
                      {saspayConfig.configured
                        ? 'Passerelle SasPay connectée — Activation immédiate après règlement'
                        : 'Passerelle SasPay en attente de clé API serveur (SASPAY_SECRET_KEY)'}
                    </span>
                  </div>
                  {saspayConfig.configured && (
                    <span style={{
                      padding: '2px 7px',
                      borderRadius: '999px',
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      backgroundColor: saspayConfig.mode === 'live' ? '#16a34a' : '#d97706',
                      color: '#ffffff',
                    }}>
                      {saspayConfig.mode === 'live' ? 'LIVE' : 'SANDBOX'}
                    </span>
                  )}
                </div>

                {/* Choix du mode SasPay: Checkout Hébergé vs Softpay Direct */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setSaspaySubMode('checkout')}
                    style={{
                      textAlign: 'left',
                      padding: '12px',
                      borderRadius: '10px',
                      border: saspaySubMode === 'checkout' ? '2px solid #013E37' : '1px solid var(--border)',
                      backgroundColor: saspaySubMode === 'checkout' ? 'rgba(1, 62, 55, 0.04)' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                      <CreditCard size={15} color="#013E37" />
                      Checkout SasPay
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Page sécurisée Wave, Orange, MTN, Moov &amp; Carte
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSaspaySubMode('softpay')}
                    style={{
                      textAlign: 'left',
                      padding: '12px',
                      borderRadius: '10px',
                      border: saspaySubMode === 'softpay' ? '2px solid #013E37' : '1px solid var(--border)',
                      backgroundColor: saspaySubMode === 'softpay' ? 'rgba(1, 62, 55, 0.04)' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                      <Smartphone size={15} color="#013E37" />
                      Push Mobile Money
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Demande directe Softpay sur votre téléphone
                    </div>
                  </button>
                </div>

                {/* Champs Softpay si sélectionné */}
                {saspaySubMode === 'softpay' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', backgroundColor: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: '10px' }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">PAYS *</label>
                        <select
                          className="form-control"
                          value={saspayCountry}
                          onChange={(e) => {
                            const nextCountry = e.target.value;
                            setSaspayCountry(nextCountry);
                            if (nextCountry === 'CI') setSaspayNetwork('wave_ci');
                            else if (nextCountry === 'BJ') setSaspayNetwork('mtn_bj');
                            else if (nextCountry === 'SN') setSaspayNetwork('wave_sn');
                          }}
                        >
                          <option value="CI">🇨🇮 Côte d’Ivoire</option>
                          <option value="BJ">🇧🇯 Bénin</option>
                          <option value="SN">🇸🇳 Sénégal</option>
                        </select>
                      </div>

                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">OPÉRATEUR MOBILE MONEY *</label>
                        <select
                          className="form-control"
                          value={saspayNetwork}
                          onChange={(e) => setSaspayNetwork(e.target.value)}
                        >
                          {(saspayConfig.supportedNetworks || [
                            { code: 'wave_ci', label: 'Wave Côte d’Ivoire', country: 'CI' },
                            { code: 'orange_ci', label: 'Orange Money CI', country: 'CI' },
                            { code: 'mtn_ci', label: 'MTN Mobile Money CI', country: 'CI' },
                            { code: 'moov_ci', label: 'Moov Money CI', country: 'CI' },
                            { code: 'mtn_bj', label: 'MTN MoMo Bénin', country: 'BJ' },
                            { code: 'moov_bj', label: 'Moov Money Bénin', country: 'BJ' },
                            { code: 'wave_sn', label: 'Wave Sénégal', country: 'SN' },
                            { code: 'orange_sn', label: 'Orange Money Sénégal', country: 'SN' },
                          ])
                            .filter((n) => n.country === saspayCountry)
                            .map((n) => (
                              <option key={n.code} value={n.code}>
                                {n.label}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">NUMÉRO MOBILE MONEY *</label>
                      <input
                        type="tel"
                        className={`form-control ${checkoutErrors.saspayPhone ? 'is-invalid' : ''}`}
                        placeholder="Ex: +2250700000000"
                        value={saspayPhone}
                        onChange={(e) => {
                          setSaspayPhone(e.target.value);
                          if (checkoutErrors.saspayPhone) setCheckoutErrors({});
                        }}
                        required
                      />
                      {checkoutErrors.saspayPhone && (
                        <div className="form-error">{checkoutErrors.saspayPhone}</div>
                      )}
                    </div>

                    {saspayNetwork === 'orange_ci' && (
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">CODE OTP ORANGE MONEY CI (#144*82#) *</label>
                        <input
                          type="text"
                          className={`form-control ${checkoutErrors.saspayOtp ? 'is-invalid' : ''}`}
                          placeholder="Composez #144*82# puis saisissez le code reçu"
                          value={saspayOtp}
                          onChange={(e) => {
                            setSaspayOtp(e.target.value);
                            if (checkoutErrors.saspayOtp) setCheckoutErrors({});
                          }}
                          required
                        />
                        {checkoutErrors.saspayOtp && (
                          <div className="form-error">{checkoutErrors.saspayOtp}</div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Panneau de suivi après push Softpay */}
                {pendingSaspayRef && (
                  <div style={{
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '10px',
                    padding: '14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e40af' }}>
                      Transaction SasPay en cours : {pendingSaspayRef}
                    </div>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: '#1e3a8a', lineHeight: 1.45 }}>
                      {saspayInstructions}
                    </p>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {pendingSaspayCheckoutUrl && (
                        <a
                          href={pendingSaspayCheckoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary"
                          style={{ padding: '8px 14px', fontSize: '0.8rem', gap: '6px' }}
                        >
                          <ExternalLink size={14} />
                          Ouvrir la page de paiement
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleVerifySaspay(pendingSaspayRef)}
                        disabled={verifyingSaspayRef === pendingSaspayRef}
                        className="btn btn-primary"
                        style={{ padding: '8px 14px', fontSize: '0.8rem', gap: '6px' }}
                      >
                        <RefreshCw size={14} className={verifyingSaspayRef ? 'animate-spin' : ''} />
                        {verifyingSaspayRef ? 'Vérification en cours...' : 'Vérifier le paiement maintenant'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Actions SasPay */}
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => setShowCheckoutModal(false)}
                    className="btn btn-secondary"
                    disabled={actionLoading}
                  >
                    Fermer
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={actionLoading || !saspayConfig.configured}
                    style={{ gap: '6px' }}
                  >
                    <ExternalLink size={15} />
                    {actionLoading
                      ? 'Initialisation SasPay...'
                      : saspaySubMode === 'checkout'
                      ? `Payer ${formatFcfa(calculatePlanPrice(selectedPlanForCheckout, billingCycle))} via SasPay`
                      : 'Envoyer la demande Mobile Money'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleDeclareSubscription} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>

                {/* Canal de règlement */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">MOYEN DE PAIEMENT SÉLECTIONNÉ *</label>
                  <select
                    className="form-control"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="wave">Wave Côte d’Ivoire (Paiement direct)</option>
                    <option value="orange_money">Orange Money CI</option>
                    <option value="mtn_money">MTN Mobile Money CI</option>
                    <option value="moov_money">Moov Money CI</option>
                    <option value="bank_transfer">Virement bancaire (Dépôt direct)</option>
                  </select>
                </div>

                {/* Instructions de paiement Mobile Money */}
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', padding: '10px 14px', fontSize: '0.7825rem', color: '#92400e', lineHeight: 1.4 }}>
                  <strong>📱 Instructions :</strong> Effectuez votre dépôt ou transfert vers le compte marchand Naforo officiel, puis reportez ci-dessous le numéro de transaction et la preuve.
                </div>

                {/* Référence transaction */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">NUMÉRO DE TRANSACTION / BORDEREAU *</label>
                  <input
                    type="text"
                    className={`form-control ${checkoutErrors.transactionNumber ? 'is-invalid' : ''}`}
                    placeholder="Ex: WAVE-982183921, Réf Orange Money..."
                    value={transactionNumber}
                    onChange={(e) => {
                      setTransactionNumber(e.target.value);
                      if (checkoutErrors.transactionNumber) setCheckoutErrors({});
                    }}
                    required
                  />
                  {checkoutErrors.transactionNumber && (
                    <div className="form-error">{checkoutErrors.transactionNumber}</div>
                  )}
                </div>

                {/* Date du règlement */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">DATE DE RÈGLEMENT *</label>
                  <input
                    type="date"
                    className="form-control"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    required
                  />
                </div>

                {/* Justificatif / Capture d'écran */}
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">PREUVE DE PAIEMENT (IMAGE OU PDF)</label>
                  <div style={{
                    border: '1.5px dashed var(--border)',
                    borderRadius: 'var(--radius)',
                    padding: '12px',
                    textAlign: 'center',
                    backgroundColor: proofFile ? 'var(--success-light)' : 'transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    position: 'relative',
                    cursor: 'pointer'
                  }}>
                    <Upload size={16} />
                    <span style={{ fontSize: '0.8125rem' }}>
                      {proofFile ? proofFile.name : 'Cliquez pour ajouter la capture d’écran'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => setProofFile(e.target.files?.[0] || null)}
                      style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                    />
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setShowCheckoutModal(false)}
                    className="btn btn-secondary"
                    disabled={actionLoading}
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={actionLoading}
                  >
                    {actionLoading ? 'Transmission...' : 'Confirmer mon réabonnement'}
                  </button>
                </div>

              </form>
            )}
          </div>
        </div>
      )}

    </Layout>
  );
}

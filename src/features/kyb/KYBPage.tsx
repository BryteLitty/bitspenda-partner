import { useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDate } from '@/lib/format';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { DatePicker } from '@/components/ui/date-picker';
import * as kybApi from '@/api/kyb';
import { getVerification, type VerificationOverview } from '@/api/verification';
import { OnlineVerificationCard } from './OnlineVerificationCard';
import { VerificationLevelCard } from './VerificationLevelCard';
import { reverifyStatusCard } from './reverifyMessage';
import { getErrorMessage } from '@/api/client';
import type {
  KYBStatusResponse,
  KYBDocument,
  KYBDocumentType,
  KYBStatus,
  BusinessInfoUpdate,
} from '@/types/kyb';
import {
  KYB_DOCUMENT_LABELS,
  KYB_REQUIRED_DOCUMENTS,
  KYB_STATUS_LABELS,
  BUSINESS_TYPES,
} from '@/types/kyb';
import {
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
  Upload,
  Trash2,
  FileText,
  Building2,
  Send,
  Check,
  Loader2,
} from 'lucide-react';

const STATUS_STYLES: Record<KYBStatus, { bg: string; border: string; text: string; icon: typeof Clock }> = {
  pending: { bg: 'bg-warning-subtle', border: 'border-warning/25', text: 'text-warning-subtle-foreground', icon: Clock },
  submitted: { bg: 'bg-info-subtle', border: 'border-info/25', text: 'text-info-subtle-foreground', icon: Loader2 },
  approved: { bg: 'bg-positive-subtle', border: 'border-positive/25', text: 'text-positive-subtle-foreground', icon: CheckCircle },
  rejected: { bg: 'bg-negative-subtle', border: 'border-negative/25', text: 'text-negative-subtle-foreground', icon: XCircle },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function KYBPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [kybData, setKybData] = useState<KYBStatusResponse | null>(null);
  const [documents, setDocuments] = useState<KYBDocument[]>([]);
  const [verification, setVerification] = useState<VerificationOverview | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Business info state
  const [editingBusinessInfo, setEditingBusinessInfo] = useState(false);
  const [savingBusinessInfo, setSavingBusinessInfo] = useState(false);
  const [businessName, setBusinessName] = useState('');
  const [businessRegNumber, setBusinessRegNumber] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [taxId, setTaxId] = useState('');
  const [incorporationDate, setIncorporationDate] = useState('');
  const [website, setWebsite] = useState('');

  // Document upload state
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Submit state
  const [submitting, setSubmitting] = useState(false);

  // keepForm: refresh status and documents only, so unsaved form edits survive an upload.
  const loadKYBData = async (opts: { keepForm?: boolean } = {}) => {
    if (!opts.keepForm) setLoading(true);
    setError('');
    try {
      const [statusData, docsData, verificationData] = await Promise.all([
        kybApi.getKYBStatus(),
        kybApi.listDocuments().catch(() => []),
        getVerification().catch(() => null),
      ]);
      setKybData(statusData);
      setDocuments(docsData || []);
      setVerification(verificationData);
      // Populate business info fields
      if (!opts.keepForm) {
        setBusinessName(statusData.business_name || '');
        setBusinessRegNumber(statusData.business_registration_number || '');
        setBusinessType(statusData.business_type || '');
        setTaxId(statusData.tax_id || '');
        setIncorporationDate(statusData.incorporation_date || '');
        setWebsite(statusData.website || '');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadKYBData();
  }, []);

  // Didit sends people back here with ?verification=done when they finish a check.
  useEffect(() => {
    if (searchParams.get('verification') !== 'done') return;
    setSuccess('Thanks, your check is done. It can take a minute to show here.');
    const next = new URLSearchParams(searchParams);
    ['verification', 'verificationSessionId', 'status'].forEach((k) => next.delete(k));
    setSearchParams(next, { replace: true });
    const t = window.setTimeout(() => void loadKYBData({ keepForm: true }), 4000);
    return () => window.clearTimeout(t);
  }, [searchParams, setSearchParams]);

  const handleSaveBusinessInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingBusinessInfo(true);

    try {
      const data: BusinessInfoUpdate = {};
      if (businessName) data.business_name = businessName;
      if (businessRegNumber) data.business_registration_number = businessRegNumber;
      if (businessType) data.business_type = businessType;
      if (taxId) data.tax_id = taxId;
      if (incorporationDate) data.incorporation_date = incorporationDate;
      if (website) data.website = website;

      await kybApi.updateBusinessInfo(data);
      setSuccess('Business information updated');
      setEditingBusinessInfo(false);
      await loadKYBData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingBusinessInfo(false);
    }
  };

  const handleFileSelect = async (docType: KYBDocumentType, file: File) => {
    setError('');
    setUploadingDoc(docType);

    try {
      await kybApi.uploadDocument(docType, file);
      setSuccess(`${KYB_DOCUMENT_LABELS[docType]} uploaded`);
      await loadKYBData({ keepForm: true });
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploadingDoc(null);
      // Reset file input
      const input = fileInputRefs.current[docType];
      if (input) input.value = '';
    }
  };

  const handleDeleteDocument = async (doc: KYBDocument) => {
    setError('');
    setDeletingDoc(doc.id);

    try {
      await kybApi.deleteDocument(doc.id);
      setSuccess('Document deleted');
      await loadKYBData({ keepForm: true });
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeletingDoc(null);
    }
  };

  const handleSubmitKYB = async () => {
    setError('');
    setSubmitting(true);

    try {
      await kybApi.submitKYB();
      setSuccess('KYB submitted for review');
      await loadKYBData();
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const getDocumentByType = (docType: KYBDocumentType): KYBDocument | undefined => {
    if (!documents || !Array.isArray(documents)) return undefined;
    return documents.find((d) => d.document_type === docType);
  };

  const getMissingRequiredDocuments = (): KYBDocumentType[] => {
    return KYB_REQUIRED_DOCUMENTS.filter((docType) => !getDocumentByType(docType));
  };

  const canSubmit = (): boolean => {
    if (!kybData) return false;
    const status = kybData.status;
    if (status !== 'pending' && status !== 'rejected') return false;
    return getMissingRequiredDocuments().length === 0;
  };

  const currentStatus: KYBStatus = kybData?.status || 'pending';
  const isEditable = currentStatus === 'pending' || currentStatus === 'rejected';

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner />
      </div>
    );
  }

  const online = verification?.enabled === true;
  const showUploads = !online || verification?.manual_allowed === true;
  const statusStyle = STATUS_STYLES[currentStatus] || STATUS_STYLES.pending;
  const StatusIcon = statusStyle.icon;
  const reverify = kybData ? reverifyStatusCard(kybData) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="KYB Verification"
        description={
          kybData?.can_transact
            ? 'Your verification level and limits, and the checks behind them'
            : 'Complete your business verification to enable transactions'
        }
      />

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-negative/25 bg-negative-subtle p-3 text-sm text-negative-subtle-foreground">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-lg bg-positive-subtle border border-positive/25 p-3 text-sm text-positive-subtle-foreground">
          <Check className="h-4 w-4" />
          {success}
        </div>
      )}

      {/* Status Card */}
      <Card className={`${statusStyle.bg} ${statusStyle.border} border`}>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-full ${statusStyle.bg}`}>
              <StatusIcon className={`h-6 w-6 ${statusStyle.text}`} />
            </div>
            <div className="flex-1">
              <h2 className={`font-semibold ${statusStyle.text}`}>
                {reverify?.title ?? KYB_STATUS_LABELS[currentStatus]}
              </h2>
              <p className="text-sm text-muted-foreground">
                {reverify?.text}
                {!reverify && currentStatus === 'pending' &&
                  (showUploads
                    ? 'Upload required documents and submit for review'
                    : 'Add your business details, then complete the two online checks below.')}
                {!reverify && currentStatus === 'submitted' &&
                  'Your verification is being reviewed. This usually takes 1-2 business days.'}
                {currentStatus === 'approved' &&
                  'Your business has been verified. You can now process transactions.'}
                {currentStatus === 'rejected' && (
                  <>
                    Your verification was rejected.{' '}
                    {kybData?.rejection_reason && (
                      <span className="font-medium">Reason: {kybData.rejection_reason}</span>
                    )}
                  </>
                )}
              </p>
              {kybData?.submitted_at && (
                <p className="text-xs text-muted-foreground mt-1">
                  Submitted on {formatDate(kybData.submitted_at)}
                </p>
              )}
              {kybData?.approved_at && (
                <p className="text-xs text-muted-foreground mt-1">
                  {reverify ? 'Previously approved on' : 'Approved on'} {formatDate(kybData.approved_at)}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {kybData?.verification_level !== undefined && <VerificationLevelCard level={kybData.verification_level} />}

      {online && verification && (
        <OnlineVerificationCard overview={verification} editable={isEditable} onError={setError} />
      )}

      <div className={showUploads ? 'grid gap-6 lg:grid-cols-2' : 'grid gap-6'}>
        {/* Business Information */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-muted-foreground" />
                <h2 className="font-semibold">Business Information</h2>
              </div>
              {isEditable && !editingBusinessInfo && (
                <Button variant="outline" size="sm" onClick={() => setEditingBusinessInfo(true)}>
                  Edit
                </Button>
              )}
            </div>

            {editingBusinessInfo ? (
              <form onSubmit={handleSaveBusinessInfo} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="businessName">Business Name *</Label>
                  <Input
                    id="businessName"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g., Acme Corporation"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="businessRegNumber">Registration Number *</Label>
                  <Input
                    id="businessRegNumber"
                    value={businessRegNumber}
                    onChange={(e) => setBusinessRegNumber(e.target.value)}
                    placeholder="e.g., RC123456"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="businessType">Business Type</Label>
                  <select
                    id="businessType"
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Select type...</option>
                    {BUSINESS_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="taxId">Tax ID</Label>
                  <Input
                    id="taxId"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="e.g., TIN123456789"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Incorporation Date</Label>
                  <DatePicker
                    value={incorporationDate}
                    onChange={setIncorporationDate}
                    placeholder="Select date"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="website">Website</Label>
                  <Input
                    id="website"
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://example.com"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <Button type="submit" disabled={savingBusinessInfo} size="sm">
                    {savingBusinessInfo ? <LoadingSpinner size="sm" /> : 'Save'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingBusinessInfo(false)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">
                    Business Name
                  </p>
                  <p className="font-medium mt-1">{businessName || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">
                    Registration Number
                  </p>
                  <p className="font-medium mt-1">{businessRegNumber || '-'}</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">
                      Business Type
                    </p>
                    <p className="font-medium mt-1">
                      {BUSINESS_TYPES.find((t) => t.value === businessType)?.label || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Tax ID</p>
                    <p className="font-medium mt-1">{taxId || '-'}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">
                      Incorporation Date
                    </p>
                    <p className="font-medium mt-1">
                      {incorporationDate ? formatDate(incorporationDate) : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Website</p>
                    <p className="font-medium mt-1">
                      {website ? (
                        <a
                          href={website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-info hover:underline"
                        >
                          {website}
                        </a>
                      ) : (
                        '-'
                      )}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Documents: the upload flow, used when online checks are off or an admin allows it */}
        {showUploads && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 mb-4">
              <FileText className="h-5 w-5 text-muted-foreground" />
              <h2 className="font-semibold">Required Documents</h2>
            </div>

            <div className="space-y-4">
              {Object.entries(KYB_DOCUMENT_LABELS).map(([docType, label]) => {
                const doc = getDocumentByType(docType as KYBDocumentType);
                const isRequired = KYB_REQUIRED_DOCUMENTS.includes(docType as KYBDocumentType);
                const isUploading = uploadingDoc === docType;
                const isDeleting = deletingDoc === doc?.id;

                return (
                  <div
                    key={docType}
                    className="flex items-center justify-between p-3 rounded-lg border bg-muted/30"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm truncate">
                          {label}
                          {isRequired && <span className="text-negative ml-1">*</span>}
                        </p>
                        {doc && (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                              doc.status === 'approved'
                                ? 'bg-positive-subtle text-positive-subtle-foreground'
                                : doc.status === 'rejected'
                                  ? 'bg-negative-subtle text-negative-subtle-foreground'
                                  : 'bg-warning-subtle text-warning-subtle-foreground'
                            }`}
                          >
                            {doc.status === 'approved' && 'Approved'}
                            {doc.status === 'rejected' && 'Rejected'}
                            {doc.status === 'pending' && 'Pending'}
                          </span>
                        )}
                      </div>
                      {doc && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {doc.file_name} ({formatFileSize(doc.file_size_bytes)})
                        </p>
                      )}
                      {doc?.review_notes && (
                        <p className="text-xs text-negative mt-1">{doc.review_notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 ml-4">
                      {isEditable && (
                        <>
                          <input
                            ref={(el) => {
                              fileInputRefs.current[docType] = el;
                            }}
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileSelect(docType as KYBDocumentType, file);
                            }}
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isUploading || isDeleting}
                            onClick={() => fileInputRefs.current[docType]?.click()}
                          >
                            {isUploading ? (
                              <LoadingSpinner size="sm" />
                            ) : (
                              <>
                                <Upload className="h-3 w-3 mr-1" />
                                {doc ? 'Replace' : 'Upload'}
                              </>
                            )}
                          </Button>
                          {doc && (
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={isDeleting || isUploading}
                              onClick={() => handleDeleteDocument(doc)}
                              className="text-negative hover:text-negative-subtle-foreground hover:bg-negative-subtle"
                            >
                              {isDeleting ? (
                                <LoadingSpinner size="sm" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          )}
                        </>
                      )}
                      {!isEditable && doc && (
                        <CheckCircle className="h-5 w-5 text-positive" />
                      )}
                      {!isEditable && !doc && (
                        <span className="text-xs text-muted-foreground">Not uploaded</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-muted-foreground mt-4">
              * Required documents. Accepted formats: PDF, JPG, PNG (max 10MB)
            </p>
          </CardContent>
        </Card>
        )}
      </div>

      {/* Submit Button */}
      {isEditable && showUploads && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">Submit for Review</h3>
                <p className="text-sm text-muted-foreground">
                  {canSubmit()
                    ? 'All required documents uploaded. Ready to submit.'
                    : `Missing ${getMissingRequiredDocuments().length} required document(s).`}
                </p>
              </div>
              <Button
                onClick={handleSubmitKYB}
                disabled={!canSubmit() || submitting}
                className="bg-primary hover:opacity-90"
              >
                {submitting ? (
                  <LoadingSpinner size="sm" />
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Submit KYB
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

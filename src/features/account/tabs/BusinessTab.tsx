import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { DatePicker } from '@/components/ui/date-picker';
import * as kybApi from '@/api/kyb';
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
  pending: { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', icon: Clock },
  submitted: { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', icon: Loader2 },
  approved: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', icon: CheckCircle },
  rejected: { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', icon: XCircle },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function BusinessTab() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [kybData, setKybData] = useState<KYBStatusResponse | null>(null);
  const [documents, setDocuments] = useState<KYBDocument[]>([]);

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

  useEffect(() => {
    loadKYBData();
  }, []);

  const loadKYBData = async () => {
    setLoading(true);
    setError('');
    try {
      const [statusData, docsData] = await Promise.all([
        kybApi.getKYBStatus(),
        kybApi.listDocuments().catch(() => []),
      ]);
      setKybData(statusData);
      setDocuments(docsData || []);
      setBusinessName(statusData.business_name || '');
      setBusinessRegNumber(statusData.business_registration_number || '');
      setBusinessType(statusData.business_type || '');
      setTaxId(statusData.tax_id || '');
      setIncorporationDate(statusData.incorporation_date || '');
      setWebsite(statusData.website || '');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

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
      await loadKYBData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploadingDoc(null);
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
      await loadKYBData();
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

  const statusStyle = STATUS_STYLES[currentStatus] || STATUS_STYLES.pending;
  const StatusIcon = statusStyle.icon;

  return (
    <div className="space-y-4 pt-2">
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 p-3 text-sm text-green-700">
          <Check className="h-4 w-4" />
          {success}
        </div>
      )}

      {/* Status Card */}
      <Card className={`${statusStyle.bg} ${statusStyle.border} border`}>
        <CardContent className="py-4">
          <div className="flex items-center gap-3">
            <StatusIcon className={`h-5 w-5 ${statusStyle.text}`} />
            <div className="flex-1">
              <span className={`font-medium ${statusStyle.text}`}>
                {KYB_STATUS_LABELS[currentStatus]}
              </span>
              <p className="text-sm text-muted-foreground">
                {currentStatus === 'pending' && 'Upload required documents and submit for review'}
                {currentStatus === 'submitted' && 'Your documents are being reviewed'}
                {currentStatus === 'approved' && 'Your business has been verified'}
                {currentStatus === 'rejected' && kybData?.rejection_reason && (
                  <>Reason: {kybData.rejection_reason}</>
                )}
              </p>
            </div>
            {kybData?.submitted_at && (
              <span className="text-xs text-muted-foreground">
                {formatDate(kybData.submitted_at)}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Business Information */}
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                <h2 className="font-semibold text-sm">Business Information</h2>
              </div>
              {isEditable && !editingBusinessInfo && (
                <Button variant="outline" size="sm" onClick={() => setEditingBusinessInfo(true)}>
                  Edit
                </Button>
              )}
            </div>

            {editingBusinessInfo ? (
              <form onSubmit={handleSaveBusinessInfo} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="businessName" className="text-xs">Business Name *</Label>
                  <Input
                    id="businessName"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g., Acme Corporation"
                    className="h-9"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="businessRegNumber" className="text-xs">Registration Number *</Label>
                  <Input
                    id="businessRegNumber"
                    value={businessRegNumber}
                    onChange={(e) => setBusinessRegNumber(e.target.value)}
                    placeholder="e.g., RC123456"
                    className="h-9"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="businessType" className="text-xs">Business Type</Label>
                  <select
                    id="businessType"
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Select type...</option>
                    {BUSINESS_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="taxId" className="text-xs">Tax ID</Label>
                  <Input
                    id="taxId"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="e.g., TIN123456789"
                    className="h-9"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Incorporation Date</Label>
                  <DatePicker
                    value={incorporationDate}
                    onChange={setIncorporationDate}
                    placeholder="Select date"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="website" className="text-xs">Website</Label>
                  <Input
                    id="website"
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://example.com"
                    className="h-9"
                  />
                </div>

                <div className="flex gap-2 pt-1">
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
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Business Name</p>
                  <p className="font-medium text-sm mt-0.5">{businessName || '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wide">Registration Number</p>
                  <p className="font-medium text-sm mt-0.5">{businessRegNumber || '-'}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Business Type</p>
                    <p className="font-medium text-sm mt-0.5">
                      {BUSINESS_TYPES.find((t) => t.value === businessType)?.label || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Tax ID</p>
                    <p className="font-medium text-sm mt-0.5">{taxId || '-'}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Incorporation Date</p>
                    <p className="font-medium text-sm mt-0.5">
                      {incorporationDate ? formatDate(incorporationDate) : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wide">Website</p>
                    <p className="font-medium text-sm mt-0.5">
                      {website ? (
                        <a
                          href={website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 hover:underline truncate block"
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

        {/* Documents */}
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center gap-2 mb-3">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <h2 className="font-semibold text-sm">Required Documents</h2>
            </div>

            <div className="space-y-3">
              {Object.entries(KYB_DOCUMENT_LABELS).map(([docType, label]) => {
                const doc = getDocumentByType(docType as KYBDocumentType);
                const isRequired = KYB_REQUIRED_DOCUMENTS.includes(docType as KYBDocumentType);
                const isUploading = uploadingDoc === docType;
                const isDeleting = deletingDoc === doc?.id;

                return (
                  <div
                    key={docType}
                    className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/30"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm truncate">
                          {label}
                          {isRequired && <span className="text-red-500 ml-1">*</span>}
                        </p>
                        {doc && (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                              doc.status === 'approved'
                                ? 'bg-green-50 text-green-700'
                                : doc.status === 'rejected'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {doc.status === 'approved' && 'Approved'}
                            {doc.status === 'rejected' && 'Rejected'}
                            {doc.status === 'pending' && 'Pending'}
                          </span>
                        )}
                      </div>
                      {doc && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {doc.file_name} ({formatFileSize(doc.file_size_bytes)})
                        </p>
                      )}
                      {doc?.review_notes && (
                        <p className="text-xs text-red-600 mt-0.5">{doc.review_notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 ml-3">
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
                            className="h-8"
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
                              className="text-red-600 hover:text-red-700 hover:bg-red-50 h-8 w-8 p-0"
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
                        <CheckCircle className="h-5 w-5 text-green-600" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-muted-foreground mt-3">
              * Required documents. Accepted: PDF, JPG, PNG (max 10MB)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Submit Button */}
      {isEditable && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-sm text-muted-foreground">
            {canSubmit()
              ? 'All required documents uploaded. Ready to submit.'
              : `Missing ${getMissingRequiredDocuments().length} required document(s).`}
          </p>
          <Button
            onClick={handleSubmitKYB}
            disabled={!canSubmit() || submitting}
            className="bg-gradient-to-r from-[#F7931A] to-[#974F23] hover:opacity-90"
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
      )}
    </div>
  );
}

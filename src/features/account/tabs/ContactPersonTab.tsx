import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DatePicker } from '@/components/ui/date-picker';
import { CountrySelect } from '@/components/ui/country-select';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import * as kycApi from '@/api/kyc';
import { getVerification } from '@/api/verification';
import { getErrorMessage } from '@/api/client';
import type {
  KYCStatusResponse,
  KYCDocument,
  KYCDocumentType,
  KYCStatus,
  PersonalInfoUpdate,
} from '@/types/kyc';
import { KYC_DOCUMENT_LABELS, KYC_STATUS_LABELS } from '@/types/kyc';
import {
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
  Upload,
  Trash2,
  Send,
  Check,
  Loader2,
  FileText,
} from 'lucide-react';

const STATUS_STYLES: Record<KYCStatus, { bg: string; border: string; text: string; icon: typeof Clock }> = {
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

export function ContactPersonTab() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [kycData, setKycData] = useState<KYCStatusResponse | null>(null);
  const [documents, setDocuments] = useState<KYCDocument[]>([]);

  // Personal info form state
  const [personalInfo, setPersonalInfo] = useState<PersonalInfoUpdate>({
    first_name: '',
    last_name: '',
    date_of_birth: '',
    nationality: '',
    id_number: '',
    id_type: undefined,
  });
  const [savingInfo, setSavingInfo] = useState(false);

  // Document upload state
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Submit state
  const [submitting, setSubmitting] = useState(false);
  // Online verification is on and uploads aren't allowed for this business.
  const [onlineOnly, setOnlineOnly] = useState(false);

  // keepForm: refresh status and documents only, so unsaved form edits survive an upload.
  const loadKYCData = async (opts: { keepForm?: boolean } = {}) => {
    if (!opts.keepForm) setLoading(true);
    setError('');
    try {
      const [statusData, docsData, verification] = await Promise.all([
        kycApi.getKYCStatus(),
        kycApi.listDocuments().catch(() => []),
        getVerification().catch(() => null),
      ]);
      setOnlineOnly(verification?.enabled === true && !verification.manual_allowed);
      setKycData(statusData);
      setDocuments(docsData || []);
      if (!opts.keepForm) {
        setPersonalInfo({
          first_name: statusData.first_name || '',
          last_name: statusData.last_name || '',
          date_of_birth: statusData.date_of_birth || '',
          nationality: statusData.nationality || '',
          id_number: statusData.id_number || '',
          id_type: statusData.id_type,
        });
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadKYCData();
  }, []);

  const handleSavePersonalInfo = async () => {
    setError('');
    setSavingInfo(true);
    try {
      await kycApi.updatePersonalInfo(personalInfo);
      setSuccess('Personal information saved');
      await loadKYCData();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingInfo(false);
    }
  };

  const handleFileSelect = async (file: File) => {
    if (!personalInfo.id_type) {
      setError('Please select an ID type first');
      return;
    }
    setError('');
    setUploading(true);
    try {
      await kycApi.uploadDocument(personalInfo.id_type, file);
      setSuccess(`${KYC_DOCUMENT_LABELS[personalInfo.id_type]} uploaded`);
      await loadKYCData({ keepForm: true });
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteDocument = async () => {
    const doc = documents[0];
    if (!doc) return;
    setError('');
    setDeleting(true);
    try {
      await kycApi.deleteDocument(doc.id);
      setSuccess('Document deleted');
      await loadKYCData({ keepForm: true });
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleSubmitKYC = async () => {
    setError('');
    setSubmitting(true);
    try {
      await kycApi.submitKYC();
      setSuccess('Identity verification submitted for review');
      await loadKYCData();
      setTimeout(() => setSuccess(''), 5000);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const uploadedDoc = documents.length > 0 ? documents[0] : null;

  const hasRequiredPersonalInfo = (): boolean => {
    return !!(
      kycData?.first_name &&
      kycData?.last_name &&
      kycData?.date_of_birth &&
      kycData?.id_type &&
      kycData?.id_number
    );
  };

  const canSubmit = (): boolean => {
    if (!kycData) return false;
    const status = kycData.status;
    if (status !== 'pending' && status !== 'rejected') return false;
    return documents.length > 0 && hasRequiredPersonalInfo();
  };

  const currentStatus: KYCStatus = kycData?.status || 'pending';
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
        <CardContent className="py-4">
          <div className="flex items-center gap-3">
            <StatusIcon className={`h-5 w-5 ${statusStyle.text}`} />
            <div className="flex-1">
              <span className={`font-medium ${statusStyle.text}`}>
                {KYC_STATUS_LABELS[currentStatus]}
              </span>
              {currentStatus === 'rejected' && kycData?.rejection_reason && (
                <p className="text-sm text-muted-foreground">
                  Reason: {kycData.rejection_reason}
                </p>
              )}
            </div>
            {kycData?.submitted_at && (
              <span className="text-xs text-muted-foreground">
                {formatDate(kycData.submitted_at)}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Personal Information & Document Upload */}
      <Card>
        <CardContent className="pt-5 space-y-4">
          <h2 className="font-semibold text-sm">Personal Information</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="first_name" className="text-xs">First Name *</Label>
              <Input
                id="first_name"
                value={personalInfo.first_name}
                onChange={(e) => setPersonalInfo({ ...personalInfo, first_name: e.target.value })}
                disabled={!isEditable}
                placeholder="First name"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="last_name" className="text-xs">Last Name *</Label>
              <Input
                id="last_name"
                value={personalInfo.last_name}
                onChange={(e) => setPersonalInfo({ ...personalInfo, last_name: e.target.value })}
                disabled={!isEditable}
                placeholder="Last name"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="date_of_birth" className="text-xs">Date of Birth *</Label>
              <DatePicker
                value={personalInfo.date_of_birth}
                onChange={(value) => setPersonalInfo({ ...personalInfo, date_of_birth: value })}
                disabled={!isEditable}
                placeholder="Select date"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="nationality" className="text-xs">Nationality</Label>
              <CountrySelect
                value={personalInfo.nationality}
                onChange={(value) => setPersonalInfo({ ...personalInfo, nationality: value })}
                disabled={!isEditable}
                placeholder="Select country"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="id_type" className="text-xs">ID Type *</Label>
              <select
                id="id_type"
                value={personalInfo.id_type || ''}
                onChange={(e) => setPersonalInfo({ ...personalInfo, id_type: e.target.value as KYCDocumentType })}
                disabled={!isEditable}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">Select ID type</option>
                {Object.entries(KYC_DOCUMENT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="id_number" className="text-xs">ID Number *</Label>
              <Input
                id="id_number"
                value={personalInfo.id_number}
                onChange={(e) => setPersonalInfo({ ...personalInfo, id_number: e.target.value })}
                disabled={!isEditable}
                placeholder="ID number"
                className="h-9"
              />
            </div>
          </div>

          {isEditable && (
            <div className="flex justify-end pt-1">
              <Button variant="outline" size="sm" onClick={handleSavePersonalInfo} disabled={savingInfo}>
                {savingInfo ? <LoadingSpinner size="sm" /> : 'Save Info'}
              </Button>
            </div>
          )}

          <hr className="my-2" />

          {/* Document Upload */}
          <h2 className="font-semibold text-sm">Government ID Document</h2>

          {onlineOnly ? (
            <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Verify your identity online with an ID scan and a quick selfie, on the Verification page.
              </p>
              <Link
                to="/kyb"
                className="inline-flex shrink-0 items-center justify-center rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted"
              >
                Go to Verification
              </Link>
            </div>
          ) : (
          <>
          {uploadedDoc ? (
            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="h-8 w-8 text-muted-foreground shrink-0" />
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{uploadedDoc.file_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {KYC_DOCUMENT_LABELS[uploadedDoc.document_type as KYCDocumentType]} &middot; {formatFileSize(uploadedDoc.file_size_bytes)}
                  </p>
                  {uploadedDoc.review_notes && (
                    <p className="text-xs text-negative mt-0.5">{uploadedDoc.review_notes}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 ml-3">
                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                  uploadedDoc.status === 'approved' ? 'bg-positive-subtle text-positive-subtle-foreground' :
                  uploadedDoc.status === 'rejected' ? 'bg-negative-subtle text-negative-subtle-foreground' :
                  'bg-warning-subtle text-warning-subtle-foreground'
                }`}>
                  {uploadedDoc.status === 'approved' ? 'Approved' : uploadedDoc.status === 'rejected' ? 'Rejected' : 'Pending'}
                </span>
                {isEditable && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={deleting}
                    onClick={handleDeleteDocument}
                    className="text-negative hover:text-negative-subtle-foreground hover:bg-negative-subtle h-8 w-8 p-0"
                  >
                    {deleting ? <LoadingSpinner size="sm" /> : <Trash2 className="h-4 w-4" />}
                  </Button>
                )}
              </div>
            </div>
          ) : isEditable ? (
            <div
              className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
              onClick={() => {
                if (!personalInfo.id_type) {
                  setError('Please select an ID type first');
                  return;
                }
                fileInputRef.current?.click();
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileSelect(file);
                }}
              />
              {uploading ? (
                <LoadingSpinner />
              ) : (
                <>
                  <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm font-medium">
                    {personalInfo.id_type ? `Upload ${KYC_DOCUMENT_LABELS[personalInfo.id_type]}` : 'Select ID type first'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">PDF, JPG, PNG (max 10MB)</p>
                </>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No document uploaded</p>
          )}
          </>
          )}
        </CardContent>
      </Card>

      {/* Submit Button */}
      {isEditable && !onlineOnly && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-sm text-muted-foreground">
            {canSubmit()
              ? 'Ready to submit'
              : !hasRequiredPersonalInfo()
                ? 'Complete personal info above'
                : 'Upload your government ID'}
          </p>
          <Button
            onClick={handleSubmitKYC}
            disabled={!canSubmit() || submitting}
            className="bg-primary hover:opacity-90"
          >
            {submitting ? <LoadingSpinner size="sm" /> : <><Send className="h-4 w-4 mr-2" />Submit</>}
          </Button>
        </div>
      )}
    </div>
  );
}

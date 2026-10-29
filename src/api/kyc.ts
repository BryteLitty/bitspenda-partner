import { apiClient } from './client';
import type { KYCStatusResponse, KYCDocument, PersonalInfoUpdate } from '@/types/kyc';

export async function getKYCStatus(): Promise<KYCStatusResponse> {
  const response = await apiClient.get<KYCStatusResponse>('/tenant/kyc/status');
  return response.data;
}

export async function listDocuments(): Promise<KYCDocument[]> {
  const response = await apiClient.get<{ documents: KYCDocument[] }>('/tenant/kyc/documents');
  return response.data.documents;
}

export async function uploadDocument(
  documentType: string,
  file: File
): Promise<{ document: KYCDocument }> {
  const formData = new FormData();
  formData.append('document_type', documentType);
  formData.append('file', file);

  const response = await apiClient.post<{ document: KYCDocument }>(
    '/tenant/kyc/documents',
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return response.data;
}

export async function deleteDocument(documentId: string): Promise<void> {
  await apiClient.delete(`/tenant/kyc/documents/${documentId}`);
}

export async function updatePersonalInfo(data: PersonalInfoUpdate): Promise<KYCStatusResponse> {
  const response = await apiClient.put<KYCStatusResponse>('/tenant/kyc/info', data);
  return response.data;
}

export async function submitKYC(): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>('/tenant/kyc/submit');
  return response.data;
}

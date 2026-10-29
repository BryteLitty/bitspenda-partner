import { apiClient } from './client';
import type { KYBStatusResponse, KYBDocument, BusinessInfoUpdate } from '@/types/kyb';

export async function getKYBStatus(): Promise<KYBStatusResponse> {
  const response = await apiClient.get<KYBStatusResponse>('/tenant/kyb/status');
  return response.data;
}

export async function listDocuments(): Promise<KYBDocument[]> {
  const response = await apiClient.get<{ documents: KYBDocument[] }>('/tenant/kyb/documents');
  return response.data.documents;
}

export async function uploadDocument(
  documentType: string,
  file: File
): Promise<{ document: KYBDocument }> {
  const formData = new FormData();
  formData.append('document_type', documentType);
  formData.append('file', file);

  const response = await apiClient.post<{ document: KYBDocument }>(
    '/tenant/kyb/documents',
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
  await apiClient.delete(`/tenant/kyb/documents/${documentId}`);
}

export async function submitKYB(): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>('/tenant/kyb/submit');
  return response.data;
}

export async function updateBusinessInfo(data: BusinessInfoUpdate): Promise<{ message: string }> {
  const response = await apiClient.put<{ message: string }>('/tenant/kyb/business-info', data);
  return response.data;
}

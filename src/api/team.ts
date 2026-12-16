import { apiClient } from './client';

export type TeamRole = 'owner' | 'admin' | 'developer' | 'viewer';

export interface TeamMember {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  role: TeamRole;
  last_login_at?: string;
  created_at: string;
  you: boolean;
}

export interface TeamInvite {
  id: string;
  email: string;
  first_name?: string;
  last_name?: string;
  role: TeamRole;
  expires_at: string;
  created_at: string;
}

export interface Team {
  members: TeamMember[];
  invites: TeamInvite[];
  max_size: number;
}

export async function getTeam(): Promise<Team> {
  const response = await apiClient.get('/tenant/team');
  return response.data;
}

export async function inviteMember(data: { email: string; first_name?: string; last_name?: string; role: TeamRole }): Promise<TeamInvite> {
  const response = await apiClient.post('/tenant/team/invites', data);
  return response.data;
}

export async function cancelInvite(id: string): Promise<void> {
  await apiClient.delete(`/tenant/team/invites/${id}`);
}

export async function changeRole(id: string, role: TeamRole): Promise<TeamMember> {
  const response = await apiClient.patch(`/tenant/team/members/${id}`, { role });
  return response.data;
}

export async function removeMember(id: string): Promise<void> {
  await apiClient.delete(`/tenant/team/members/${id}`);
}

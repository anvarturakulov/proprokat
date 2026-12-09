import axios from 'axios';

export type ChangeLogAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'POST' | 'UNPOST';

export interface ChangeLogItem {
  path: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface ChangeLogEntry {
  id: number;
  entityType: 'DOCUMENT' | 'REFERENCE';
  entityId: string;
  action: ChangeLogAction;
  userId: number | null;
  userName: string | null;
  changedAt: number;
  title: string;
  changes: ChangeLogItem[];
}

export async function fetchChangeLogs(
  entityType: 'DOCUMENT' | 'REFERENCE',
  entityId: number | string,
  token: string | undefined,
): Promise<ChangeLogEntry[]> {
  if (!token || entityId == null) return [];
  const uri =
    process.env.NEXT_PUBLIC_DOMAIN +
    `/api/change-logs?entityType=${entityType}&entityId=${entityId}`;
  const response = await axios.get(uri, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
}

export async function fetchDeletedChangeLogs(
  entityType: 'DOCUMENT' | 'REFERENCE',
  token: string | undefined,
  type?: string,
): Promise<ChangeLogEntry[]> {
  if (!token) return [];
  const params = new URLSearchParams({ entityType, deleted: '1' });
  if (type) params.set('type', type);
  const uri = process.env.NEXT_PUBLIC_DOMAIN + `/api/change-logs?${params.toString()}`;
  const response = await axios.get(uri, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(response.data) ? response.data : [];
}

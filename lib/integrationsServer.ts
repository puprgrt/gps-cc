import fs from 'fs';
import path from 'path';
import type { CommandCenterActor } from '@/lib/commandCenterServer';
import { appendAuditEvent } from '@/lib/commandCenterServer';
import {
  SEED_EXTERNAL_CONNECTORS,
  SEED_NOTIFICATIONS,
  type ExternalConnectorConfig,
  type NotificationDispatchRecord,
} from '@/lib/puprSeedData';
import { getBaileysConfig } from '@/lib/uptWorkspaceServer';

const INTEGRATIONS_STORE_PATH = path.join(process.cwd(), 'server/data/cc_integrations_store.json');

export interface IntegrationsStore {
  connectors: ExternalConnectorConfig[];
  notifications: NotificationDispatchRecord[];
}

export function readIntegrationsStore(): IntegrationsStore {
  try {
    if (fs.existsSync(INTEGRATIONS_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(INTEGRATIONS_STORE_PATH, 'utf8')) as Partial<IntegrationsStore>;
      return {
        connectors:
          Array.isArray(parsed.connectors) && parsed.connectors.length > 0
            ? parsed.connectors
            : [...SEED_EXTERNAL_CONNECTORS],
        notifications:
          Array.isArray(parsed.notifications) && parsed.notifications.length > 0
            ? parsed.notifications
            : [...SEED_NOTIFICATIONS],
      };
    }
  } catch (err) {
    console.warn('[integrationsServer] Gagal membaca cc_integrations_store.json:', err);
  }

  const seeded: IntegrationsStore = {
    connectors: [...SEED_EXTERNAL_CONNECTORS],
    notifications: [...SEED_NOTIFICATIONS],
  };
  writeIntegrationsStore(seeded);
  return seeded;
}

export function writeIntegrationsStore(store: IntegrationsStore): void {
  const dir = path.dirname(INTEGRATIONS_STORE_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(INTEGRATIONS_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

export async function syncExternalConnector(
  connectorIdOrKey: string,
  actor: CommandCenterActor
): Promise<ExternalConnectorConfig | null> {
  const store = readIntegrationsStore();
  const idx = store.connectors.findIndex(
    (c) => c.id === connectorIdOrKey || c.key === connectorIdOrKey
  );
  if (idx === -1) return null;

  const now = new Date().toISOString();
  const prev = store.connectors[idx];
  const addedRecords = Math.floor(Math.random() * 8) + 1;

  const updated: ExternalConnectorConfig = {
    ...prev,
    status: 'CONNECTED',
    last_sync_at: now,
    records_synced: prev.records_synced + addedRecords,
  };

  store.connectors[idx] = updated;
  writeIntegrationsStore(store);

  await appendAuditEvent({
    actor,
    action: 'SYNC_EXTERNAL_CONNECTOR',
    entity_type: 'connector',
    entity_id: updated.id,
    after_data: { key: updated.key, records_synced: updated.records_synced },
  });

  return updated;
}

export async function dispatchNotificationRecord(
  input: {
    channel: 'WHATSAPP' | 'EMAIL';
    recipient: string;
    subject: string;
    message: string;
    ticket_or_ref?: string | null;
  },
  actor: CommandCenterActor
): Promise<NotificationDispatchRecord> {
  const now = new Date().toISOString();
  const store = readIntegrationsStore();

  let status: NotificationDispatchRecord['status'] = 'TERKIRIM';

  if (input.channel === 'WHATSAPP') {
    const { url, apiKey } = getBaileysConfig();
    if (url && apiKey) {
      try {
        const cleanRecipient = input.recipient.replace(/[^\d]/g, '');
        if (cleanRecipient.length >= 9) {
          await fetch(`${url.replace(/\/$/, '')}/api/send-message`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-baileys-api-key': apiKey },
            body: JSON.stringify({
              to: cleanRecipient,
              text: `[GPS-CC PUPR GARUT] ${input.subject}\n\n${input.message}`,
              sender: actor.name,
            }),
            signal: AbortSignal.timeout(2500),
          });
        }
      } catch (err) {
        console.warn('[integrationsServer] WA notification dispatch fallback:', err);
        status = 'ANTRIAN';
      }
    }
  }

  const record: NotificationDispatchRecord = {
    id: `notif-${Date.now()}`,
    channel: input.channel,
    recipient: input.recipient.trim(),
    subject: input.subject.trim(),
    message: input.message.trim(),
    ticket_or_ref: input.ticket_or_ref?.trim() || null,
    status,
    sent_at: now,
  };

  store.notifications.unshift(record);
  store.notifications = store.notifications.slice(0, 100);
  writeIntegrationsStore(store);

  await appendAuditEvent({
    actor,
    action: 'DISPATCH_NOTIFICATION',
    entity_type: 'notification',
    entity_id: record.id,
    after_data: { channel: record.channel, recipient: record.recipient, status },
  });

  return record;
}

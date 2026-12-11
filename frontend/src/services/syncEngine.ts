import { v4 as uuidv4 } from 'uuid';
import { localDb } from '../db/dexie';
import { seedClientDemoIntoIndexedDb, simulateSapMovementClient } from './clientFallback';
import type { Movement, Possession } from '../types';

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(baseIso);
  d.setDate(d.getDate() + (days || 180));
  return d.toISOString();
}

export async function bootstrapFromServer(): Promise<boolean> {
  try {
    const res = await fetch('/api/bootstrap');
    if (!res.ok) return false;
    const data = await res.json();

    const pendingQueue = await localDb.syncQueue.toArray();
    const pendingIds = new Set(pendingQueue.map((q) => q.id));

    await localDb.transaction(
      'rw',
      [
        localDb.employees,
        localDb.epiItems,
        localDb.kits,
        localDb.movements,
        localDb.possessions,
        localDb.syncLogs,
        localDb.sapConfig,
        localDb.users,
        localDb.movementReasons
      ],
      async () => {
        await localDb.employees.clear();
        await localDb.employees.bulkPut(data.employees || []);

        await localDb.kits.clear();
        await localDb.kits.bulkPut(data.kits || []);

        await localDb.syncLogs.clear();
        await localDb.syncLogs.bulkPut(data.syncLogs || []);

        if (data.users && data.users.length > 0) {
          await localDb.users.clear();
          await localDb.users.bulkPut(data.users);
        }

        if (data.movementReasons && data.movementReasons.length > 0) {
          await localDb.movementReasons.clear();
          await localDb.movementReasons.bulkPut(data.movementReasons);
        }

        if (data.sapConfig) {
          await localDb.sapConfig.put(data.sapConfig);
        }

        // Se não há pendências locais, sincroniza estoque, movimentações e posses do servidor
        if (pendingIds.size === 0) {
          await localDb.epiItems.clear();
          await localDb.epiItems.bulkPut(data.epiItems || []);

          await localDb.movements.clear();
          await localDb.movements.bulkPut(data.movements || []);

          await localDb.possessions.clear();
          await localDb.possessions.bulkPut(data.possessions || []);
        } else {
          // Mantém registros locais pendentes e mescla os do servidor que não conflitam
          for (const m of data.movements || []) {
            if (!pendingIds.has(m.id)) {
              await localDb.movements.put(m);
            }
          }
        }
      }
    );

    return true;
  } catch {
    // Fallback para hospedagem estática (ex: Netlify) sem backend Node local
    const empCount = await localDb.employees.count();
    if (empCount === 0) {
      await seedClientDemoIntoIndexedDb();
    }
    return false;
  }
}

export async function seedOffshoreDemoClient(): Promise<void> {
  try {
    const res = await fetch('/api/seed/offshore', { method: 'POST' });
    if (res.ok) {
      await localDb.syncQueue.clear();
      await bootstrapFromServer();
      return;
    }
  } catch {
    // Fallback estático
  }
  await seedClientDemoIntoIndexedDb();
}

async function applyLocalStockAndPossessions(movement: Movement, now: string) {
  for (const item of movement.items) {
    const epi = await localDb.epiItems.get(item.epi_item_id);
    if (epi) {
      if (movement.type === 'EXIT') {
        await localDb.epiItems.update(epi.id, {
          stock_local: Math.max(0, epi.stock_local - item.quantity)
        });
      } else if (movement.type === 'ENTRY' && item.return_to_stock !== false) {
        await localDb.epiItems.update(epi.id, {
          stock_local: epi.stock_local + item.quantity
        });
      }
    }

    if (movement.type === 'EXIT') {
      const possession: Possession = {
        id: uuidv4(),
        employee_id: movement.employee_id,
        epi_item_id: item.epi_item_id,
        sap_item_code: item.sap_item_code,
        item_name: item.name,
        ca_number: item.ca_number,
        quantity: item.quantity,
        delivered_at: now,
        expected_return_at: addDaysIso(now, item.lifespan_days),
        movement_id: movement.id,
        status: 'ACTIVE'
      };
      await localDb.possessions.put(possession);
    } else if (movement.type === 'ENTRY' && item.possession_id) {
      await localDb.possessions.update(item.possession_id, { status: 'RETURNED' });
    }
  }
}

export async function recordMovementOfflineFirst(
  movement: Movement,
  isSimulatedOffline: boolean
): Promise<Movement> {
  const now = movement.created_at || new Date().toISOString();
  const isPendingApproval = movement.approval_status === 'PENDING_APPROVAL';

  await localDb.transaction(
    'rw',
    [localDb.movements, localDb.epiItems, localDb.possessions, localDb.syncQueue],
    async () => {
      await localDb.movements.put(movement);

      if (!isPendingApproval) {
        await applyLocalStockAndPossessions(movement, now);
      }

      await localDb.syncQueue.put({
        id: movement.id,
        movement,
        created_at: now,
        attempts: 0,
        last_error: null
      });
    }
  );

  const canSyncNow = navigator.onLine && !isSimulatedOffline;
  if (canSyncNow) {
    await processSyncQueue();
    const updated = await localDb.movements.get(movement.id);
    if (updated) return updated;
  }

  return movement;
}

export async function approveMovementOfflineFirst(
  movementId: string,
  approvedBy: string,
  isSimulatedOffline: boolean
): Promise<void> {
  const mov = await localDb.movements.get(movementId);
  if (!mov) return;
  const now = new Date().toISOString();

  await localDb.transaction(
    'rw',
    [localDb.movements, localDb.epiItems, localDb.possessions, localDb.syncQueue],
    async () => {
      const updatedMov: Movement = {
        ...mov,
        approval_status: 'APPROVED',
        approved_by: approvedBy,
        approved_at: now,
        sap_status: mov.integrate_sap ? 'PENDING' : 'SKIPPED'
      };
      await localDb.movements.put(updatedMov);
      await applyLocalStockAndPossessions(updatedMov, mov.created_at);

      if (navigator.onLine && !isSimulatedOffline) {
        try {
          const res = await fetch(`/api/movements/${movementId}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ approved_by: approvedBy })
          });
          if (res.ok) {
            const data = await res.json();
            await localDb.movements.update(movementId, {
              sap_status: data.sap_status || updatedMov.sap_status,
              sap_doc_entry: data.sap_doc_entry ?? null,
              sap_doc_num: data.sap_doc_num ?? null,
              synced_at: data.synced_at ?? now
            });
            return;
          }
        } catch {
          // Fallback estático
        }
      }

      await localDb.syncQueue.put({
        id: updatedMov.id,
        movement: updatedMov,
        created_at: now,
        attempts: 0,
        last_error: null
      });
    }
  );

  if (navigator.onLine && !isSimulatedOffline) {
    await processSyncQueue();
  }
}

export async function rejectMovementOfflineFirst(
  movementId: string,
  approvedBy: string
): Promise<void> {
  const now = new Date().toISOString();
  await localDb.movements.update(movementId, {
    approval_status: 'REJECTED',
    approved_by: approvedBy,
    approved_at: now,
    sap_status: 'CANCELLED'
  });
  await localDb.syncQueue.delete(movementId);
  try {
    await fetch(`/api/movements/${movementId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved_by: approvedBy })
    });
  } catch {
    // Offline / estático
  }
}

let isSyncing = false;

export async function processSyncQueue(): Promise<{ synced: number; errors: number }> {
  if (isSyncing) return { synced: 0, errors: 0 };
  isSyncing = true;

  let synced = 0;
  let errors = 0;

  try {
    // FIFO: ordena por created_at crescente
    const queue = await localDb.syncQueue.orderBy('created_at').toArray();
    for (const qItem of queue) {
      try {
        const res = await fetch('/api/movements/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(qItem.movement)
        });

        let result;
        if (res.ok) {
          result = await res.json();
        } else {
          // Fallback estático (Netlify) usando Simulador SAP local
          result = await simulateSapMovementClient(qItem.movement);
        }

        await localDb.movements.update(qItem.id, {
          sap_status: result.sap_status,
          sap_doc_entry: result.sap_doc_entry ?? null,
          sap_doc_num: result.sap_doc_num ?? null,
          sap_payload: result.sap_payload ?? null,
          sap_response: result.sap_response ?? null,
          sap_error: result.sap_error ?? null,
          synced_at: result.synced_at ?? new Date().toISOString()
        });

        await localDb.syncQueue.delete(qItem.id);

        if (result.sap_status === 'ERROR') {
          errors += 1;
        } else {
          synced += 1;
        }
      } catch (err) {
        // Se falhar por ausência de backend em hospedagem estática, simula localmente
        try {
          const result = await simulateSapMovementClient(qItem.movement);
          await localDb.movements.update(qItem.id, {
            sap_status: result.sap_status,
            sap_doc_entry: result.sap_doc_entry ?? null,
            sap_doc_num: result.sap_doc_num ?? null,
            sap_payload: result.sap_payload ?? null,
            sap_response: result.sap_response ?? null,
            synced_at: result.synced_at
          });
          await localDb.syncQueue.delete(qItem.id);
          synced += 1;
        } catch {
          errors += 1;
          const message = err instanceof Error ? err.message : 'Erro de rede na sincronização';
          await localDb.syncQueue.update(qItem.id, {
            attempts: (qItem.attempts || 0) + 1,
            last_error: message
          });
        }
      }
    }

    // Atualiza logs e saldos SAP do servidor após processar a fila
    if (queue.length > 0) {
      await bootstrapFromServer();
    }
  } finally {
    isSyncing = false;
  }

  return { synced, errors };
}

export async function retryMovementSync(movementId: string): Promise<void> {
  const res = await fetch(`/api/sync/retry/${movementId}`, { method: 'POST' });
  if (!res.ok) {
    throw new Error('Falha ao reprocessar movimentação.');
  }
  await bootstrapFromServer();
}

import { eq } from 'drizzle-orm'
import { db } from './db'
import { devices, type SyncStatus } from './schema'

export interface AnnouncedDevice {
  id: string
  name: string
  type: 'pc' | 'phone' | 'tablet' | 'other'
  ipAddress: string
  httpPort: number
  userId: string
  lastSeenAt: Date | number
}

class DevicesRepository {
  getAll() {
    return db.select().from(devices).all()
  }

  getById(id: string) {
    return db.select().from(devices).where(eq(devices.id, id)).get()
  }

  upsertFromAnnounce(a: AnnouncedDevice) {
    const now = new Date()
    const existing = this.getById(a.id)

    if (existing) {
      db.update(devices)
        .set({
          name: a.name,
          type: a.type,
          ipAddress: a.ipAddress,
          httpPort: a.httpPort,
          userId: a.userId,
          lastSeenAt: now,
          updatedAt: now,
        })
        .where(eq(devices.id, a.id))
        .run()
      return
    }

    db.insert(devices)
      .values({
        id: a.id,
        name: a.name,
        type: a.type,
        ipAddress: a.ipAddress,
        httpPort: a.httpPort,
        userId: a.userId,
        sendStatus: 'pending',
        receiveStatus: 'pending',
        lastSeenAt: now,
      })
      .run()
  }

  setSendStatus(id: string, status: SyncStatus) {
    db.update(devices)
      .set({ sendStatus: status, updatedAt: new Date() })
      .where(eq(devices.id, id))
      .run()
  }

  setReceiveStatus(id: string, status: SyncStatus) {
    db.update(devices)
      .set({ receiveStatus: status, updatedAt: new Date() })
      .where(eq(devices.id, id))
      .run()
  }

  updateLastSync(id: string) {
    db.update(devices).set({ lastSyncAt: new Date() }).where(eq(devices.id, id)).run()
  }

  updatePreferences(
    id: string,
    prefs: {
      syncMode: string
      maxFileSize: number
      syncAllChats: boolean
      allowedChats: string
    },
  ) {
    db.update(devices)
      .set({
        syncMode: prefs.syncMode,
        maxFileSize: prefs.maxFileSize,
        syncAllChats: prefs.syncAllChats,
        allowedChats: prefs.allowedChats,
        updatedAt: new Date(),
      })
      .where(eq(devices.id, id))
      .run()
  }

  getReceivable() {
    return db.select().from(devices).where(eq(devices.receiveStatus, 'allowed')).all()
  }

  delete(id: string) {
    db.delete(devices).where(eq(devices.id, id)).run()
  }
}

export const devicesRepository = new DevicesRepository()

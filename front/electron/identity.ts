import { app } from 'electron'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { DeviceType } from './db/schema'

export interface DeviceIdentity {
  id: string
  name: string
  type: DeviceType
}

let cached: DeviceIdentity | null = null

function identityFilePath(): string {
  return path.join(app.getPath('userData'), 'device-identity.json')
}

// Персистентная локальная идентичность устройства — генерируется один раз при первом запуске.
export function getDeviceIdentity(): DeviceIdentity {
  if (cached) return cached

  const filePath = identityFilePath()

  try {
    cached = JSON.parse(fs.readFileSync(filePath, 'utf-8'))
    return cached!
  } catch {
    const identity: DeviceIdentity = {
      id: crypto.randomUUID(),
      name: os.hostname(),
      type: 'pc',
    }
    fs.writeFileSync(filePath, JSON.stringify(identity, null, 2), 'utf-8')
    cached = identity
    return identity
  }
}

export function updateDeviceIdentity(
  patch: Partial<Pick<DeviceIdentity, 'name' | 'type'>>,
): DeviceIdentity {
  const updated = { ...getDeviceIdentity(), ...patch }
  fs.writeFileSync(identityFilePath(), JSON.stringify(updated, null, 2), 'utf-8')
  cached = updated
  return updated
}

import CryptoJS from 'crypto-js'
import { defineStore } from 'pinia'
import { ref } from 'vue'

export const usePinStore = defineStore('pin', () => {
  const savedHash = localStorage.getItem('user_pin_hash')
  const savedLen = localStorage.getItem('user_pin_length')
  const saveRound = localStorage.getItem('user_pin_round')

  // Новые настройки из localStorage
  const savedAutoLock = localStorage.getItem('user_pin_autolock')
  const savedTimeout = localStorage.getItem('user_pin_timeout')
  const savedLockOnReload = localStorage.getItem('user_pin_lock_reload')

  const isRoundCode = ref<boolean>(saveRound !== 'false')
  const isRegPin = ref<boolean>(false)
  const pinHash = ref<string | null>(savedHash)

  // НОВОЕ: Настройки таймера и блокировки
  const autoLockEnabled = ref<boolean>(savedAutoLock !== 'false') // Вкл по умолчанию
  const lockTimeoutMinutes = ref<number>(savedTimeout ? parseInt(savedTimeout, 10) : 10) // 10 минут по умолчанию
  const lockOnReload = ref<boolean>(savedLockOnReload !== 'false') // Вкл по умолчанию

  // Блокируем при старте ТОЛЬКО если включена настройка "Блокировка при входе"
  const isLocked = ref<boolean>(!!savedHash && lockOnReload.value)
  const isPassword = ref<boolean>(!!pinHash.value)
  const pinLength = ref<number>(savedLen ? parseInt(savedLen, 10) : 4)

  let inactivityTimer: ReturnType<typeof setTimeout> | null = null

  // === ОБНОВЛЕННЫЙ ТАЙМЕР ===
  const startInactivityTimer = () => {
    if (inactivityTimer) clearTimeout(inactivityTimer)
    // Не запускаем, если: уже заблокировано, нет пароля, или автоблокировка выключена
    if (isLocked.value || !isPassword.value || !autoLockEnabled.value) return

    inactivityTimer = setTimeout(
      () => {
        lock()
        console.log(`Чат заблокирован после ${lockTimeoutMinutes.value} минут неактивности`)
      },
      lockTimeoutMinutes.value * 60 * 1000,
    )
  }

  const resetInactivityTimer = () => {
    if (!isLocked.value && isPassword.value) {
      startInactivityTimer()
    }
  }

  const stopInactivityTimer = () => {
    if (inactivityTimer) clearTimeout(inactivityTimer)
  }

  // === МЕТОДЫ СОХРАНЕНИЯ НАСТРОЕК ===
  const setAutoLock = (val: boolean) => {
    autoLockEnabled.value = val
    localStorage.setItem('user_pin_autolock', String(val))
    if (val) resetInactivityTimer()
    else stopInactivityTimer()
  }

  const setLockTimeout = (minutes: number) => {
    lockTimeoutMinutes.value = minutes
    localStorage.setItem('user_pin_timeout', String(minutes))
    resetInactivityTimer() // Перезапускаем таймер с новым временем
  }

  const setLockOnReload = (val: boolean) => {
    lockOnReload.value = val
    localStorage.setItem('user_pin_lock_reload', String(val))
  }

  const hashPin = (pin: string): string => {
    return CryptoJS.SHA256(pin).toString()
  }

  const startSetPin = () => {
    isLocked.value = true
    isRegPin.value = true
    stopInactivityTimer()
  }

  const verifyPin = (inputPin: string): boolean => {
    if (!pinHash.value) return false
    return hashPin(inputPin) === pinHash.value
  }

  const handlePinSuccess = (pin: string): boolean => {
    if (isRegPin.value) {
      setPin(pin)
      isRegPin.value = false
      return true
    } else {
      const isValid = verifyPin(pin)
      if (isValid) unlock()
      return isValid
    }
  }

  const setPin = (newPin: string | null) => {
    if (newPin) {
      const hashed = hashPin(newPin)
      pinHash.value = hashed
      pinLength.value = newPin.length

      localStorage.setItem('user_pin_hash', hashed)
      localStorage.setItem('user_pin_length', newPin.length.toString())

      isPassword.value = true
      isLocked.value = false
      startInactivityTimer()
    } else {
      pinHash.value = null
      pinLength.value = 4

      localStorage.removeItem('user_pin_hash')
      localStorage.removeItem('user_pin_length')

      isPassword.value = false
      isLocked.value = false
      stopInactivityTimer()
    }
  }

  const unlock = () => {
    isLocked.value = false
    startInactivityTimer()
  }

  const lock = () => {
    if (isPassword.value) {
      isLocked.value = true
      stopInactivityTimer()
    }
  }

  const setRoundPin = (newValue?: boolean | Event) => {
    if (typeof newValue === 'boolean') {
      isRoundCode.value = newValue
    } else {
      isRoundCode.value = !isRoundCode.value
    }
    localStorage.setItem('user_pin_round', String(isRoundCode.value))
  }

  return {
    isRoundCode,
    isRegPin,
    startSetPin,
    isLocked,
    isPassword,
    pinLength,
    autoLockEnabled,
    lockTimeoutMinutes,
    lockOnReload,
    setPin,
    verifyPin,
    handlePinSuccess,
    unlock,
    lock,
    setRoundPin,
    setAutoLock,
    setLockTimeout,
    setLockOnReload,
    resetInactivityTimer,
    stopInactivityTimer,
  }
})

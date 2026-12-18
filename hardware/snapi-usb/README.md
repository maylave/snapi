# Snapi USB

ESP32-C3 или ESP32-S3 подключается к Windows по USB и хранит сообщения и небольшие файлы в LittleFS. Snapi USB — отдельная программа на компьютере. Она обнаруживает прошитую плату и открывает локальную страницу http://127.0.0.1:8765. Интернет и Wi-Fi не нужны.

## Сборка прошивки

Скетч находится в SnapiUsb/SnapiUsb.ino и собирается с Arduino ESP32 2.0.17. Выбирай цель по чипу, который сообщает загрузчик. Для цели S3 ниже указана конфигурация с 4 МиБ флеш-памяти. Сверь объём памяти платы перед записью.

- ESP32-C3: `esp32:esp32:esp32c3:CDCOnBoot=cdc,PartitionScheme=default`
- ESP32-S3: `esp32:esp32:esp32s3:USBMode=hwcdc,CDCOnBoot=cdc,FlashSize=4M,PartitionScheme=default`

## Сборка Windows EXE

Из папки hardware/snapi-usb:

~~~powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install pyserial pyinstaller
.venv/Scripts/python.exe -m PyInstaller --onefile --name Snapi-USB --add-data "index.html;." bridge.py
~~~

Полученный EXE можно перенести на ПК без интернета. Запусти его один раз за сеанс Windows. Когда программа увидит плату, откроется браузер. Файлы ограничены 256 КиБ. Сообщения и файлы добавляются через локальную страницу. История основного приложения Snapi не импортируется. Слот microSD не используется.

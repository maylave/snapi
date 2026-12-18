#include <Arduino.h>
#include <LittleFS.h>
#include <Preferences.h>

constexpr size_t MaxRecord = 262144 + 2048;
bool storageReady = false;

bool validId(const String &id) {
  if (id.length() != 24) return false;
  for (size_t i = 0; i < id.length(); ++i) {
    const char ch = id[i];
    if (!((ch >= '0' && ch <= '9') || (ch >= 'a' && ch <= 'f'))) return false;
  }
  return true;
}

void sendData(const String &data) {
  Serial.printf("OK %u\n", static_cast<unsigned>(data.length()));
  Serial.print(data);
}

void listRecords() {
  File root = LittleFS.open("/");
  String ids;
  for (File entry = root.openNextFile(); entry; entry = root.openNextFile()) {
    const String name = entry.name();
    if (validId(name)) {
      ids += name;
      ids += '\n';
    }
    entry.close();
  }
  sendData(ids);
}

void readRecord(const String &path, bool metadataOnly) {
  File entry = LittleFS.open(path, FILE_READ);
  if (!entry || entry.isDirectory()) { Serial.println("ERR missing"); return; }
  if (metadataOnly) {
    sendData(entry.readStringUntil('\n'));
    return;
  }
  Serial.printf("OK %u\n", static_cast<unsigned>(entry.size()));
  uint8_t bytes[1024];
  while (entry.available()) {
    const size_t count = entry.read(bytes, sizeof(bytes));
    if (!count) break;
    Serial.write(bytes, count);
  }
}

void writeRecord(const String &path, size_t count) {
  if (count > MaxRecord || count == 0) { Serial.println("ERR size"); return; }
  const char *temporary = "/pending";
  File file = LittleFS.open(temporary, FILE_WRITE);
  if (!file) { Serial.println("ERR full"); return; }
  Serial.println("READY");
  uint8_t bytes[1024];
  bool written = true;
  while (count > 0) {
    const size_t step = min(count, sizeof(bytes));
    if (Serial.readBytes(reinterpret_cast<char *>(bytes), step) != step) { written = false; break; }
    if (file.write(bytes, step) != step) written = false;
    count -= step;
  }
  file.close();
  if (written && LittleFS.rename(temporary, path)) {
    Serial.println("OK");
  } else {
    LittleFS.remove(temporary);
    Serial.println("ERR write");
  }
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(1800);
  Preferences preferences;
  if (preferences.begin("snapiusb", false)) {
    storageReady = LittleFS.begin(!preferences.getBool("initialized", false));
    if (storageReady) {
      preferences.putBool("initialized", true);
      LittleFS.remove("/pending");
    }
    preferences.end();
  }
}

void loop() {
  if (!Serial.available()) { delay(10); return; }
  String command = Serial.readStringUntil('\n');
  command.trim();
  if (command == "HELLO") { Serial.println("SNAPI-USB 1"); return; }
  if (!storageReady) { Serial.println("ERR storage"); return; }
  if (command == "LIST") { listRecords(); return; }

  const int first = command.indexOf(' ');
  if (first < 0) { Serial.println("ERR command"); return; }
  const String action = command.substring(0, first);
  const int second = command.indexOf(' ', first + 1);
  const String id = second < 0 ? command.substring(first + 1) : command.substring(first + 1, second);
  if (!validId(id)) { Serial.println("ERR id"); return; }
  const String path = "/" + id;
  if (action == "GET" || action == "META") readRecord(path, action == "META");
  else if (action == "PUT" && second >= 0) writeRecord(path, command.substring(second + 1).toInt());
  else Serial.println("ERR command");
}

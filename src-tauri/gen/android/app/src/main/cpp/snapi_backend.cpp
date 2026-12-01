#include <jni.h>
#include <cstdlib>
#include <string>
#include <unistd.h>

namespace node {
int Start(int argc, char** argv);
}

extern "C" JNIEXPORT jint JNICALL
Java_com_mi_snapi_1app_BackendService_runBackend(JNIEnv* env, jobject, jstring storage, jstring notificationToken) {
  const char* raw = env->GetStringUTFChars(storage, nullptr);
  if (!raw) return 1;
  std::string directory(raw);
  env->ReleaseStringUTFChars(storage, raw);

  if (chdir(directory.c_str()) != 0) return 2;
  setenv("HOME", directory.c_str(), 1);
  setenv("APPDATA", directory.c_str(), 1);
  setenv("SNAPI_PORT", "3000", 1);
  setenv("SNAPI_EMBEDDED_ANDROID", "1", 1);

  const char* token = env->GetStringUTFChars(notificationToken, nullptr);
  if (!token) return 3;
  setenv("SNAPI_ANDROID_NOTIFICATION_TOKEN", token, 1);
  env->ReleaseStringUTFChars(notificationToken, token);

  std::string executable = "node";
  std::string entry = directory + "/snapi-server.cjs";
  char* args[] = {executable.data(), entry.data(), nullptr};
  return node::Start(2, args);
}

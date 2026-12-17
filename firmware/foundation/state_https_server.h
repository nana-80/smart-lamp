#pragma once
#include "state_service.h"
#include "scene_api.h"
#include "device_settings.h"
#include "schedule_api.h"
#include "../provisioning/control_verifier.h"
#include <WiFi.h>
#include <atomic>
#include <esp_https_server.h>
namespace euphoria {
bool parseStatePatch(const char* body,size_t length,StateCommand& command);
// Certificate/key buffers and the boot ID must outlive the running server.
// Never expose this behind plaintext transport. Not started by the self-test image.
class StateHttpsServer {
public:
  StateHttpsServer(StateService& service,ControlVerifier& verifier,SceneApi* scenes=nullptr,DeviceSettings* settings=nullptr,ScheduleApi* schedules=nullptr):service_(service),verifier_(verifier),sceneApi_(scenes),settings_(settings),schedules_(schedules),server_(nullptr),bootId_(nullptr) {}
  bool start(const uint8_t* cert,size_t certLen,const uint8_t* key,size_t keyLen,const char* bootId,uint16_t port);
  void stop();
  void tickOutput(Controller& controller);
  void tickSchedules();
private:
  static void runOutput(void* context);
  std::atomic<bool> outputPending_{false};
  Controller* outputController_=nullptr;
  static esp_err_t handle(httpd_req_t* req);
  static esp_err_t handleStream(httpd_req_t* req);
  static esp_err_t handleDevice(httpd_req_t* req);
  static esp_err_t handleScenes(httpd_req_t* req);
  static esp_err_t handleSchedule(httpd_req_t* req);
  static bool authorizeRequest(httpd_req_t* req, StateHttpsServer& server);
  void broadcast(const StateSnapshot& state,const char* commandId);
  StateService& service_; ControlVerifier& verifier_; SceneApi* sceneApi_; DeviceSettings* settings_; ScheduleApi* schedules_; httpd_handle_t server_; const char* bootId_;
};
}


#include "state_https_server.h"
#include <ArduinoJson.h>
#include <WiFi.h>
#include <lwip/sockets.h>
#include <string.h>
#include <stdlib.h>
#include <mbedtls/platform_util.h>
#include <time.h>
namespace euphoria {
static unsigned peerPort(int fd) {
  sockaddr_in peer = {};
  socklen_t length = sizeof(peer);
  return getpeername(fd, reinterpret_cast<sockaddr*>(&peer), &length) == 0 ? ntohs(peer.sin_port) : 0;
}
struct StreamSession {
  uint8_t marker;
  unsigned port;
};
static void releaseStream(void* context) {
  auto* session = static_cast<StreamSession*>(context);
  Serial.printf("DIAG ms=%lu stream=closed port=%u\n", millis(), session->port);
  free(session);
}
static esp_err_t respondAndClose(httpd_req_t* req,const char* body,size_t size) {
  const int socket=httpd_req_to_sockfd(req);
  const esp_err_t sent=httpd_resp_send(req,body,size);
  Serial.printf("DIAG ms=%lu http=%d port=%u sent=%d\n", millis(), int(req->method), peerPort(socket), int(sent));
  // Leave a completed HTTPS session available for the next control request.
  return sent;
}
static esp_err_t error(httpd_req_t* req,const char* status,const char* code,const char* message) {
  StaticJsonDocument<256> doc; doc["code"]=code; doc["message"]=message;
  char out[256]; size_t n=serializeJson(doc,out,sizeof(out)); httpd_resp_set_status(req,status); httpd_resp_set_type(req,"application/json"); return respondAndClose(req,out,n);
}
static bool known(const char* key,const char* const* keys,size_t n) { for(size_t i=0;i<n;i++) if(strcmp(key,keys[i])==0) return true; return false; }
static bool parsePatch(JsonObjectConst obj,StateCommand& cmd) {
  const char* allowed[]={"power","brightness","color","effect","expected"};
  if(obj.size()==0) return false;
  for(JsonPairConst p:obj) if(!known(p.key().c_str(),allowed,5)) return false;
  cmd.expectedBoot[0]=0;
  cmd.expectedRevision=0;
  if(obj.containsKey("expected")) {
    JsonObjectConst guard=obj["expected"].as<JsonObjectConst>();
    const auto boot=guard["bootId"].as<JsonString>();
    if(guard.size()!=2 || boot.size()==0 || boot.size()>64 || memchr(boot.c_str(),0,boot.size()) ||
       !guard["revision"].is<uint32_t>()) return false;
    memcpy(cmd.expectedBoot,boot.c_str(),boot.size()+1);
    cmd.expectedRevision=guard["revision"];
  }
  if(obj.containsKey("power")) { if(!obj["power"].is<bool>()) return false; cmd.fields|=SetPower; cmd.power=obj["power"].as<bool>(); }
  if(obj.containsKey("brightness")) { if(!obj["brightness"].is<int>()) return false; cmd.fields|=SetBrightness; cmd.brightness=obj["brightness"].as<int>(); }
  if(obj.containsKey("color")) {
    JsonObjectConst c=obj["color"].as<JsonObjectConst>(); const char* keys[]={"r","g","b"}; if(c.isNull() || c.size()!=3) return false;
    for(JsonPairConst p:c) if(!known(p.key().c_str(),keys,3)) return false;
    for(const char* k:keys) if(!c[k].is<int>() || c[k].as<int>()<0 || c[k].as<int>()>255) return false;
    cmd.fields|=SetColor; cmd.color={c["r"].as<uint8_t>(),c["g"].as<uint8_t>(),c["b"].as<uint8_t>()};
  }
  if(obj.containsKey("effect")) {
    JsonObjectConst e=obj["effect"].as<JsonObjectConst>(); const char* keys[]={"name","periodMs"}; if(e.isNull() || e.size()!=2) return false;
    for(JsonPairConst p:e) if(!known(p.key().c_str(),keys,2)) return false;
    const char* name=e["name"].as<const char*>(); if(!name || !e["periodMs"].is<int>()) return false;
    if(!parseEffect(name,cmd.effect)) return false;
    cmd.fields|=SetEffect; cmd.periodMs=e["periodMs"].as<int>();
  }
  return cmd.fields!=0;
}
bool parseStatePatch(const char* body,size_t length,StateCommand& command) {
  if(!body || !length || length>512) return false;
  StaticJsonDocument<768> input; StateCommand parsed=command; parsed.fields=0;
  if(deserializeJson(input,body,length) || !input.is<JsonObject>() || !parsePatch(input.as<JsonObjectConst>(),parsed)) return false;
  command=parsed; return true;
}
bool StateHttpsServer::start(const uint8_t* cert,size_t certLen,const uint8_t* key,size_t keyLen,const char* bootId,uint16_t port) {
  if(server_ || !sceneApi_ || !cert || !certLen || !key || !keyLen || !bootId || strnlen(bootId,65)==0 || strnlen(bootId,65)>64 || !port || WiFi.status()!=WL_CONNECTED) return false;
  httpd_ssl_config_t config=HTTPD_SSL_CONFIG_DEFAULT(); config.transport_mode=HTTPD_SSL_TRANSPORT_SECURE; config.cacert_pem=cert; config.cacert_len=certLen; config.prvtkey_pem=key; config.prvtkey_len=keyLen; config.port_secure=port; config.httpd.uri_match_fn=httpd_uri_match_wildcard; config.httpd.max_uri_handlers=settings_?15:8;
  if(schedules_) config.httpd.max_uri_handlers+=3;
  // The ESP32 SDK uses 16 KiB TLS records in each direction. Leave room
  // for handshake allocations while serving one stream and two HTTPS clients.
  config.httpd.max_open_sockets = 3;
  // Keep the long-lived stream when short HTTPS requests fill the slots.
  config.httpd.lru_purge_enable = false;
  if(httpd_ssl_start(&server_,&config)!=ESP_OK) { server_=nullptr; return false; }
  bootId_=bootId;
  httpd_uri_t get={}; get.uri="/v1/state"; get.method=HTTP_GET; get.handler=handle; get.user_ctx=this;
  httpd_uri_t patch={}; patch.uri="/v1/state"; patch.method=HTTP_PATCH; patch.handler=handle; patch.user_ctx=this;
  httpd_uri_t stream={}; stream.uri="/v1/stream"; stream.method=HTTP_GET; stream.handler=handleStream; stream.user_ctx=this; stream.is_websocket=true;
  httpd_uri_t scenesGet={}; scenesGet.uri="/v1/scenes"; scenesGet.method=HTTP_GET; scenesGet.handler=handleScenes; scenesGet.user_ctx=this;
  httpd_uri_t scenesPost={}; scenesPost.uri="/v1/scenes"; scenesPost.method=HTTP_POST; scenesPost.handler=handleScenes; scenesPost.user_ctx=this;
  httpd_uri_t scenePut={}; scenePut.uri="/v1/scenes/*"; scenePut.method=HTTP_PUT; scenePut.handler=handleScenes; scenePut.user_ctx=this;
  httpd_uri_t sceneDelete={}; sceneDelete.uri="/v1/scenes/*"; sceneDelete.method=HTTP_DELETE; sceneDelete.handler=handleScenes; sceneDelete.user_ctx=this;
  httpd_uri_t sceneApply={}; sceneApply.uri="/v1/scenes/*"; sceneApply.method=HTTP_POST; sceneApply.handler=handleScenes; sceneApply.user_ctx=this;
  if(httpd_register_uri_handler(server_,&get)!=ESP_OK || httpd_register_uri_handler(server_,&patch)!=ESP_OK || httpd_register_uri_handler(server_,&stream)!=ESP_OK ||
     httpd_register_uri_handler(server_,&scenesGet)!=ESP_OK || httpd_register_uri_handler(server_,&scenesPost)!=ESP_OK ||
     httpd_register_uri_handler(server_,&scenePut)!=ESP_OK || httpd_register_uri_handler(server_,&sceneDelete)!=ESP_OK || httpd_register_uri_handler(server_,&sceneApply)!=ESP_OK) { stop(); return false; }
  if(settings_) {
    const struct {const char* path; httpd_method_t method;} routes[]={
      {"/v1/device",HTTP_GET}, {"/v1/effects",HTTP_GET}, {"/v1/device/settings",HTTP_PUT}, {"/v1/device/wifi",HTTP_POST},
      {"/v1/device/wifi/confirm",HTTP_POST}, {"/v1/device/restart",HTTP_POST}, {"/v1/device/factory-reset",HTTP_POST},
    };
    for(const auto& route:routes) {
      httpd_uri_t uri={};
      uri.uri=route.path; uri.method=route.method; uri.handler=handleDevice; uri.user_ctx=this;
      if(httpd_register_uri_handler(server_,&uri)!=ESP_OK) { stop(); return false; }
    }
  }
  if(schedules_) {
    for(const auto method:{HTTP_GET,HTTP_PUT,HTTP_DELETE}) {
      httpd_uri_t uri={};
      uri.uri="/v1/schedules/*"; uri.method=method; uri.handler=handleSchedule; uri.user_ctx=this;
      if(httpd_register_uri_handler(server_,&uri)!=ESP_OK) { stop(); return false; }
    }
  }
  return true;
}
void StateHttpsServer::stop() { if(server_) httpd_ssl_stop(server_); server_=nullptr; bootId_=nullptr; outputPending_.store(false); }
bool StateHttpsServer::authorizeRequest(httpd_req_t* req,StateHttpsServer& server) {
  char header[72]={}; const size_t len=httpd_req_get_hdr_value_len(req,"Authorization");
  bool ok=len==71 && httpd_req_get_hdr_value_str(req,"Authorization",header,sizeof(header))==ESP_OK && strncmp(header,"Bearer ",7)==0 && server.verifier_.authorize(header+7,64,true);
  volatile char* wipe=header; for(size_t i=0;i<sizeof(header);i++) wipe[i]=0; return ok;
}
static size_t streamMessage(const StateSnapshot& snapshot,const char* bootId,const char* commandId,char* out,size_t size) {
  StaticJsonDocument<512> doc; doc["type"]="state"; if(commandId) doc["commandId"]=commandId;
  JsonObject state=doc.createNestedObject("state"); const State& s=snapshot.state; state["power"]=s.power; state["brightness"]=s.brightness;
  JsonObject color=state.createNestedObject("color"); color["r"]=s.color.r; color["g"]=s.color.g; color["b"]=s.color.b;
  JsonObject effect=state.createNestedObject("effect"); effect["name"]=effectName(s.effect); effect["periodMs"]=s.periodMs;
  state["revision"]=snapshot.revision; state["bootId"]=bootId; if(measureJson(doc)>=size) return 0; return serializeJson(doc,out,size);
}
esp_err_t StateHttpsServer::handleStream(httpd_req_t* req) {
  StateHttpsServer* self=static_cast<StateHttpsServer*>(req->user_ctx); if(!self || !self->bootId_) return ESP_FAIL;
  if(req->method==HTTP_GET) {
    // IDF 4.4 calls this after upgrade: authenticate before sending state.
    if(!authorizeRequest(req,*self) || req->sess_ctx || (self->settings_ && self->settings_->resetting())) return ESP_FAIL;
    auto* session = static_cast<StreamSession*>(malloc(sizeof(StreamSession)));
    if (!session) return ESP_FAIL;
    session->marker = 0xa7;
    session->port = peerPort(httpd_req_to_sockfd(req));
    req->sess_ctx = session;
    req->free_ctx = releaseStream;
    Serial.printf("DIAG ms=%lu stream=open port=%u\n", millis(), session->port);
    char payload[512]; size_t n=streamMessage(self->service_.snapshot(),self->bootId_,nullptr,payload,sizeof(payload)); if(!n) return ESP_FAIL;
    httpd_ws_frame_t frame={}; frame.type=HTTPD_WS_TYPE_TEXT; frame.payload=reinterpret_cast<uint8_t*>(payload); frame.len=n; return httpd_ws_send_frame(req,&frame);
  }
  const uint8_t* authenticated=static_cast<const uint8_t*>(req->sess_ctx); if(!authenticated || *authenticated!=0xa7) return ESP_FAIL;
  // Commands are accepted only over HTTPS. Unexpected WS data closes the session.
  return ESP_FAIL;
}
void StateHttpsServer::runOutput(void* context) {
  auto& server=*static_cast<StateHttpsServer*>(context);
  if(!server.settings_ || !server.settings_->resetting()) {
    server.tickSchedules();
    server.outputController_->tick(millis());
  }
  server.outputPending_.store(false);
}
void StateHttpsServer::tickSchedules() {
  StateSnapshot snapshot;
  if(schedules_ && schedules_->tick(service_,millis(),time(nullptr),snapshot)) broadcast(snapshot,nullptr);
}
esp_err_t StateHttpsServer::handleSchedule(httpd_req_t* req) {
  auto& self=*static_cast<StateHttpsServer*>(req->user_ctx);
  if(!authorizeRequest(req,self)) return error(req,"401 Unauthorized","unauthorized","Authentication required");
  if(req->method!=HTTP_GET) {
    char commandId[37]={};
    if(httpd_req_get_hdr_value_str(req,"X-Command-Id",commandId,sizeof(commandId))!=ESP_OK || !validCommandId(commandId))
      return error(req,"400 Bad Request","invalid_command","Invalid command ID");
  }
  char body[512];
  if(req->content_len>sizeof(body))
    return error(req,"400 Bad Request","invalid_body","Request is too large");
  size_t received=0;
  while(received<req->content_len) {
    const int count=httpd_req_recv(req,body+received,req->content_len-received);
    if(count<=0) return error(req,"400 Bad Request","invalid_body","Incomplete request");
    received+=count;
  }
  const char* method=req->method==HTTP_GET?"GET":req->method==HTTP_PUT?"PUT":"DELETE";
  const char* id=req->uri+sizeof("/v1/schedules/")-1;
  if (req->method==HTTP_GET && !strcmp(id,"__inventory")) {
    DynamicJsonDocument inventory(4096);
    if(self.schedules_->execute(method,id,body,received,self.settings_,inventory)!=200 || inventory.overflowed())
      return error(req,"503 Service Unavailable","schedule_unavailable","Schedule inventory is unavailable");
    String output;
    const auto length=measureJson(inventory);
    if (!output.reserve(length+1) || serializeJson(inventory,output)!=length)
      return error(req,"503 Service Unavailable","schedule_unavailable","Schedule inventory is unavailable");
    httpd_resp_set_type(req,"application/json");
    return respondAndClose(req,output.c_str(),length);
  }
  StaticJsonDocument<1024> response;
  const int status=self.schedules_->execute(method,id,body,received,self.settings_,response);
  if(status==204) {
    httpd_resp_set_status(req,"204 No Content");
    return respondAndClose(req,nullptr,0);
  }
  if(status==400) return error(req,"400 Bad Request","invalid_schedule","Invalid schedule");
  if(status==404) return error(req,"404 Not Found","missing_schedule","Schedule does not exist");
  if(status==409) return error(req,"409 Conflict","schedule_conflict","Schedules overlap or the light's schedule storage is full");
  if(status!=200 || response.overflowed()) return error(req,"503 Service Unavailable","schedule_unavailable","Schedule storage is unavailable");
  char output[512];
  const auto size=serializeJson(response,output,sizeof(output));
  httpd_resp_set_type(req,"application/json");
  return respondAndClose(req,output,size);
}
void StateHttpsServer::tickOutput(Controller& controller) {
  if (!server_ || outputPending_.exchange(true)) return;
  outputController_=&controller;
  if (httpd_queue_work(server_,runOutput,this)!=ESP_OK) outputPending_.store(false);
}
void StateHttpsServer::broadcast(const StateSnapshot& snapshot,const char* commandId) {
  if(!server_ || !bootId_) return; char payload[512]; size_t n=streamMessage(snapshot,bootId_,commandId,payload,sizeof(payload)); if(!n) return;
  size_t count=4; int fds[4]; if(httpd_get_client_list(server_,&count,fds)!=ESP_OK) return;
  for(size_t i=0;i<count;i++) {
    if(httpd_ws_get_fd_info(server_,fds[i])!=HTTPD_WS_CLIENT_WEBSOCKET) continue;
    const uint8_t* authenticated=static_cast<const uint8_t*>(httpd_sess_get_ctx(server_,fds[i])); if(!authenticated || *authenticated!=0xa7) continue;
    httpd_ws_frame_t frame={}; frame.type=HTTPD_WS_TYPE_TEXT; frame.payload=reinterpret_cast<uint8_t*>(payload); frame.len=n;
    if(httpd_ws_send_frame_async(server_,fds[i],&frame)!=ESP_OK) {
      Serial.printf("DIAG ms=%lu stream=send_failed port=%u\n", millis(), peerPort(fds[i]));
      httpd_sess_trigger_close(server_,fds[i]);
    }
  }
}
esp_err_t StateHttpsServer::handleDevice(httpd_req_t* req) {
  auto* self=static_cast<StateHttpsServer*>(req->user_ctx);
  if(!self || !self->settings_ || !self->bootId_) return ESP_FAIL;
  if(!authorizeRequest(req,*self)) return error(req,"401 Unauthorized","unauthorized","Authentication required");
  if(self->settings_ && self->settings_->resetting()) return error(req,"503 Service Unavailable","reset_pending","The light is resetting");
  if(req->content_len>384) return error(req,"400 Bad Request","invalid_body","Request is too large");
  char commandId[37]={};
  if(req->method!=HTTP_GET && httpd_req_get_hdr_value_str(req,"X-Command-Id",commandId,sizeof(commandId))!=ESP_OK)
    return error(req,"400 Bad Request","invalid_command","Invalid command ID");
  char body[384]={};
  size_t length=0;
  while(length<req->content_len) {
    const int received=httpd_req_recv(req,body+length,req->content_len-length);
    if(received<=0) {
      mbedtls_platform_zeroize(body,sizeof(body));
      return error(req,"400 Bad Request","invalid_body","Incomplete request");
    }
    length+=received;
  }
  const char* method=req->method==HTTP_GET?"GET":req->method==HTTP_PUT?"PUT":"POST";
  StaticJsonDocument<1024> response;
  const int code=self->settings_->execute(method,req->uri,commandId,body,length,self->bootId_,response);
  mbedtls_platform_zeroize(body,sizeof(body));
  if(response.overflowed()) return error(req,"500 Internal Server Error","response_too_large","Device response could not be encoded");
  const char* status=code==200?"200 OK":code==202?"202 Accepted":code==409?"409 Conflict":code==503?"503 Service Unavailable":"400 Bad Request";
  char out[1024];
  const size_t size=serializeJson(response,out,sizeof(out));
  httpd_resp_set_type(req,"application/json");
  httpd_resp_set_status(req,status);
  return respondAndClose(req,out,size);
}
esp_err_t StateHttpsServer::handleScenes(httpd_req_t* req) {
  StateHttpsServer* self=static_cast<StateHttpsServer*>(req->user_ctx); if(!self || !self->sceneApi_ || !self->bootId_) return ESP_FAIL;
  if(!authorizeRequest(req,*self)) return error(req,"401 Unauthorized","unauthorized","Authentication required");
  if(self->settings_ && self->settings_->resetting()) return error(req,"503 Service Unavailable","reset_pending","The light is resetting");
  const char* method=req->method==HTTP_GET?"GET":req->method==HTTP_POST?"POST":req->method==HTTP_PUT?"PUT":req->method==HTTP_DELETE?"DELETE":nullptr;
  if(!method || req->content_len>512) return error(req,"400 Bad Request","invalid_request","Invalid scene request");
  char commandId[37]={}; if(req->method!=HTTP_GET && (httpd_req_get_hdr_value_len(req,"X-Command-Id")!=36 || httpd_req_get_hdr_value_str(req,"X-Command-Id",commandId,sizeof(commandId))!=ESP_OK)) return error(req,"400 Bad Request","invalid_request","Invalid command ID");
  char body[513]; size_t received=0; while(received<req->content_len) { int n=httpd_req_recv(req,body+received,req->content_len-received); if(n<=0) return error(req,"400 Bad Request","invalid_request","Incomplete body"); received+=size_t(n); }
  char* output=static_cast<char*>(malloc(16384)); if(!output) return error(req,"500 Internal Server Error","out_of_memory","Unable to process request");
  SceneApiResult result=self->sceneApi_->execute(method,req->uri,req->method==HTTP_GET?nullptr:commandId,body,received,millis(),self->bootId_,output,16384);
  const char* status=result.status==200?"200 OK":result.status==201?"201 Created":result.status==204?"204 No Content":result.status==400?"400 Bad Request":result.status==404?"404 Not Found":result.status==405?"405 Method Not Allowed":result.status==409?"409 Conflict":result.status==503?"503 Service Unavailable":"500 Internal Server Error";
  httpd_resp_set_status(req,status); if(result.status!=204) httpd_resp_set_type(req,"application/json"); esp_err_t sent=respondAndClose(req,result.length?output:nullptr,result.length); free(output);
  if(result.stateChanged) self->broadcast(result.snapshot,commandId); return sent;
}
esp_err_t StateHttpsServer::handle(httpd_req_t* req) {
  StateHttpsServer* self=static_cast<StateHttpsServer*>(req->user_ctx); if(!self || !self->bootId_) return ESP_FAIL;
  if(!authorizeRequest(req,*self)) return error(req,"401 Unauthorized","unauthorized","Authentication required");
  if(self->settings_ && self->settings_->resetting()) return error(req,"503 Service Unavailable","reset_pending","The light is resetting");
  StateSnapshot snapshot; bool changed=false; char commandId[37]={};
  if(req->method==HTTP_GET) snapshot=self->service_.snapshot();
  else if(req->method==HTTP_PATCH) {
    StateCommand cmd={};
    if(httpd_req_get_hdr_value_len(req,"X-Command-Id")!=36 || httpd_req_get_hdr_value_str(req,"X-Command-Id",cmd.id,sizeof(cmd.id))!=ESP_OK || req->content_len==0 || req->content_len>512) return error(req,"400 Bad Request","invalid_request","Invalid command");
    char body[513]; size_t received=0; while(received<req->content_len) { int n=httpd_req_recv(req,body+received,req->content_len-received); if(n<=0) return error(req,"400 Bad Request","invalid_request","Incomplete body"); received+=size_t(n); }
    if(!parseStatePatch(body,received,cmd)) return error(req,"400 Bad Request","invalid_request","Invalid state update");
    if(self->sceneApi_ && self->sceneApi_->hasCommandId(cmd.id)) return error(req,"409 Conflict","command_conflict","Command ID already used");
    CommandResult result=self->service_.apply(cmd,millis(),snapshot,self->bootId_);
    if(result==CommandResult::Applied) { changed=true; memcpy(commandId,cmd.id,sizeof(commandId)); }
    if(result==CommandResult::Conflict) return error(req,"409 Conflict","command_conflict","Command ID reused with different content");
    if(result==CommandResult::StaleState) return error(req,"409 Conflict","state_changed","State changed since verification");
    if(result!=CommandResult::Applied && result!=CommandResult::Duplicate) return error(req,"400 Bad Request","invalid_request","Invalid state update");
  } else return ESP_FAIL;
  StaticJsonDocument<512> output; const State& s=snapshot.state; output["power"]=s.power; output["brightness"]=s.brightness;
  JsonObject color=output.createNestedObject("color"); color["r"]=s.color.r; color["g"]=s.color.g; color["b"]=s.color.b;
  JsonObject effect=output.createNestedObject("effect"); effect["name"]=effectName(s.effect); effect["periodMs"]=s.periodMs;
  output["revision"]=snapshot.revision; output["bootId"]=self->bootId_; char out[512]; size_t n=serializeJson(output,out,sizeof(out)); httpd_resp_set_type(req,"application/json"); esp_err_t sent=respondAndClose(req,out,n); if(changed) self->broadcast(snapshot,commandId); return sent;
}
}

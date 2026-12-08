#include "scene_api.h"
#include "state_https_server.h"
#include <ArduinoJson.h>
#include <mbedtls/sha256.h>
#include <string.h>
namespace euphoria {
static bool validSceneId(const char* id) { if(!id) return false; size_t n=strnlen(id,65); if(!n || n>64) return false; for(size_t i=0;i<n;i++) { char c=id[i]; if(!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='_'||c=='-')) return false; } return true; }
static bool fingerprint(const char* method,const char* path,const char* body,size_t n,uint8_t out[32]) {
  mbedtls_sha256_context ctx; mbedtls_sha256_init(&ctx); int rc=mbedtls_sha256_starts_ret(&ctx,0);
  if(!rc) rc=mbedtls_sha256_update_ret(&ctx,reinterpret_cast<const uint8_t*>(method),strlen(method)+1);
  if(!rc) rc=mbedtls_sha256_update_ret(&ctx,reinterpret_cast<const uint8_t*>(path),strlen(path)+1);
  if(!rc && n) rc=mbedtls_sha256_update_ret(&ctx,reinterpret_cast<const uint8_t*>(body),n);
  if(!rc) rc=mbedtls_sha256_finish_ret(&ctx,out); mbedtls_sha256_free(&ctx); return rc==0;
}
static SceneApiResult problem(int status,const char* code,char* out,size_t capacity) {
  SceneApiResult result={status,0,false,{}}; StaticJsonDocument<192> doc; doc["code"]=code; doc["message"]=code;
  if(measureJson(doc)+1>capacity) { result.status=500; return result; } result.length=serializeJson(doc,out,capacity); return result;
}
static void sceneJson(JsonObject obj,const Scene& scene) {
  obj["id"]=scene.id; obj["name"]=scene.name; obj["power"]=scene.state.power; obj["brightness"]=scene.state.brightness;
  JsonObject color=obj.createNestedObject("color"); color["r"]=scene.state.color.r; color["g"]=scene.state.color.g; color["b"]=scene.state.color.b;
  JsonObject effect=obj.createNestedObject("effect"); effect["name"]=scene.state.effect==Effect::Pulse?"pulse":"static"; effect["periodMs"]=scene.state.periodMs;
}
static bool parseScene(const char* body,size_t n,Scene& scene) {
  if(!body || !n || n>512) return false; StaticJsonDocument<1024> doc;
  if(deserializeJson(doc,body,n) || !doc.is<JsonObjectConst>()) return false; JsonObjectConst object=doc.as<JsonObjectConst>();
  const char* keys[]={"id","name","power","brightness","color","effect"}; if(object.size()!=6) return false;
  for(JsonPairConst entry:object) { bool found=false; for(const char* key:keys) if(strcmp(entry.key().c_str(),key)==0) found=true; if(!found) return false; }
  const char* id=object["id"].as<const char*>(); const char* name=object["name"].as<const char*>();
  if(!validSceneId(id) || !name || !strnlen(name,65) || strnlen(name,65)>64) return false;
  StaticJsonDocument<512> patch; for(size_t i=2;i<6;i++) { if(!object.containsKey(keys[i])) return false; patch[keys[i]]=object[keys[i]]; }
  char encoded[512]; size_t count=serializeJson(patch,encoded,sizeof(encoded)); StateCommand cmd={};
  if(!count || count>=sizeof(encoded) || !parseStatePatch(encoded,count,cmd) || cmd.fields!=15 || cmd.brightness<0 || cmd.brightness>100 || cmd.periodMs<1000 || cmd.periodMs>10000) return false;
  memset(&scene,0,sizeof(scene)); memcpy(scene.id,id,strlen(id)); memcpy(scene.name,name,strlen(name));
  scene.state={cmd.power,uint8_t(cmd.brightness),uint8_t(cmd.brightness?cmd.brightness:1),cmd.color,cmd.effect,uint16_t(cmd.periodMs)}; return validState(scene.state);
}
bool SceneApi::hasCommandId(const char* id) const { if(!validCommandId(id)) return false; for(size_t i=0;i<count_;i++) if(strcmp(cache_[i].id,id)==0) return true; return false; }
SceneApiResult SceneApi::execute(const char* method,const char* path,const char* id,const char* body,size_t bodyLength,uint32_t now,const char* bootId,char* out,size_t capacity) {
  if(!out || capacity<64) return {500,0,false,{}};
  if(!method || !path || !bootId || strnlen(bootId,65)==0 || strnlen(bootId,65)>64 || strnlen(method,8)>=8 || strnlen(path,96)>=96 || bodyLength>512 || (bodyLength && !body)) return problem(400,"invalid_request",out,capacity);
  if(!scenes_.ready()) return problem(503,"scene_storage_unavailable",out,capacity);
  if(strcmp(method,"GET")==0 && strcmp(path,"/v1/scenes")==0) {
    DynamicJsonDocument doc(8192); JsonArray list=doc.createNestedArray("scenes"); for(size_t i=0;i<scenes_.count();i++) sceneJson(list.createNestedObject(),*scenes_.get(i));
    if(doc.overflowed() || measureJson(doc)+1>capacity) return problem(500,"response_too_large",out,capacity); SceneApiResult result={200,serializeJson(doc,out,capacity),false,{}}; return result;
  }
  // Reserve enough room for any mutation response before changing persistent state.
  if(capacity<sizeof(cache_[0].body)) return problem(500,"response_too_large",out,capacity);
  if(!validCommandId(id)) return problem(400,"invalid_command_id",out,capacity); uint8_t digest[32]; if(!fingerprint(method,path,body,bodyLength,digest)) return problem(500,"hash_failed",out,capacity);
  for(size_t i=0;i<count_;i++) if(strcmp(cache_[i].id,id)==0) {
    if(memcmp(cache_[i].fingerprint,digest,32)!=0) return problem(409,"command_conflict",out,capacity);
    if(cache_[i].length+1>capacity) return problem(500,"response_too_large",out,capacity);
    memcpy(out,cache_[i].body,cache_[i].length); out[cache_[i].length]=0; return {cache_[i].status,cache_[i].length,false,cache_[i].snapshot};
  }
  if(state_.hasCommandId(id)) return problem(409,"command_conflict",out,capacity);
  bool create=strcmp(method,"POST")==0 && strcmp(path,"/v1/scenes")==0;
  const char* prefix="/v1/scenes/"; char sceneId[65]={}; bool apply=false;
  if(!create) {
    if(strncmp(path,prefix,strlen(prefix))!=0) return problem(404,"not_found",out,capacity);
    const char* tail=path+strlen(prefix); const char* slash=strchr(tail,'/'); size_t len=slash ? size_t(slash-tail) : strlen(tail);
    if(!len || len>64 || (slash && strcmp(slash,"/apply")!=0)) return problem(404,"not_found",out,capacity);
    memcpy(sceneId,tail,len); if(!validSceneId(sceneId)) return problem(400,"invalid_scene_id",out,capacity); apply=slash!=nullptr;
  }
  SceneApiResult result={500,0,false,{}}; StaticJsonDocument<1024> response;
  if(create || (!apply && strcmp(method,"PUT")==0)) {
    Scene scene={}; if(!parseScene(body,bodyLength,scene) || (!create && strcmp(scene.id,sceneId)!=0)) return problem(400,"invalid_scene",out,capacity);
    if(create && scenes_.getById(scene.id)) return problem(409,"scene_exists",out,capacity);
    if(create && scenes_.count()>=MAX_SCENES) return problem(409,"scene_limit",out,capacity);
    if(!create && !scenes_.getById(scene.id)) return problem(404,"not_found",out,capacity);
    sceneJson(response.to<JsonObject>(),scene);
    if(response.overflowed() || measureJson(response)+1>sizeof(cache_[0].body)) return problem(500,"response_too_large",out,capacity);
    if(!(create ? scenes_.create(scene) : scenes_.update(scene))) return problem(500,"scene_write_failed",out,capacity);
    result.status=create ? 201 : 200;
  } else if(!apply && strcmp(method,"DELETE")==0 && bodyLength==0) {
    if(!scenes_.getById(sceneId)) return problem(404,"not_found",out,capacity); if(!scenes_.remove(sceneId)) return problem(500,"scene_write_failed",out,capacity); result.status=204;
  } else if(apply && strcmp(method,"POST")==0 && bodyLength==0) {
    const Scene* scene=scenes_.getById(sceneId); if(!scene) return problem(404,"not_found",out,capacity);
    StateCommand cmd={}; memcpy(cmd.id,id,37); cmd.fields=15; cmd.power=scene->state.power; cmd.brightness=scene->state.brightness; cmd.color=scene->state.color; cmd.effect=scene->state.effect; cmd.periodMs=scene->state.periodMs; cmd.sceneTransition=true;
    CommandResult applied=state_.apply(cmd,now,result.snapshot); if(applied!=CommandResult::Applied) return problem(applied==CommandResult::Conflict?409:500,"state_apply_failed",out,capacity);
    result.status=200; result.stateChanged=true; const State& state=result.snapshot.state; response["power"]=state.power; response["brightness"]=state.brightness;
    JsonObject color=response.createNestedObject("color"); color["r"]=state.color.r; color["g"]=state.color.g; color["b"]=state.color.b;
    JsonObject effect=response.createNestedObject("effect"); effect["name"]=state.effect==Effect::Pulse?"pulse":"static"; effect["periodMs"]=state.periodMs;
    response["revision"]=result.snapshot.revision; response["bootId"]=bootId;
  } else return problem(405,"method_not_allowed",out,capacity);
  if(result.status!=204) { if(response.overflowed() || measureJson(response)+1>capacity || measureJson(response)+1>sizeof(cache_[0].body)) return problem(500,"response_too_large",out,capacity); result.length=serializeJson(response,out,capacity); }
  Entry& entry=cache_[next_]; memcpy(entry.id,id,37); memcpy(entry.fingerprint,digest,32); entry.status=result.status; entry.length=result.length; memcpy(entry.body,out,result.length); entry.body[result.length]=0; entry.snapshot=result.snapshot; next_=(next_+1)%8; if(count_<8) ++count_;
  return result;
}
}

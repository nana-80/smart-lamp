#include <Arduino.h>
#include <math.h>
#include <string.h>
#include "lighting.h"
#include "controller.h"
#include "scenes.h"
#include "scene_api.h"
#include "state_service.h"
#include "state_https_server.h"
#include "preferences_scenes.h"
#include "preferences_store.h"
#include "../provisioning/setup_gate.h"
#include "../provisioning/secure_ble.h"
#include "../provisioning/control_verifier.h"
#include "../provisioning/mdns_advertiser.h"
using namespace euphoria;
static int failures=0;
static void check(bool condition,const char* name) { Serial.print(condition?"PASS ":"FAIL "); Serial.println(name); if(!condition) ++failures; }
class MemoryStore : public StateStore {
public: uint8_t data[RECORD_SIZE]={}; size_t size=0; int writes=0; bool fail=false;
  bool read(uint8_t* out,size_t capacity,size_t& length) override { if(!size || size>capacity) return false; memcpy(out,data,size); length=size; return true; }
  bool write(const uint8_t* in,size_t n) override { ++writes; if(fail || n!=RECORD_SIZE) return false; memcpy(data,in,n); size=n; return true; }
};
class MemorySceneStore : public SceneStore {
public: uint8_t data[SCENE_STORAGE_BYTES]={}; size_t size=0; bool fail=false;
  SceneReadResult read(uint8_t* out,size_t capacity,size_t& length) override { if(!size) return SceneReadResult::Missing; if(size>capacity) return SceneReadResult::Error; memcpy(out,data,size); length=size; return SceneReadResult::Ok; }
  bool write(const uint8_t* in,size_t length) override { if(fail || length>sizeof(data)) return false; memcpy(data,in,length); size=length; return true; }
};
class CaptureSink : public LedSink { public: OutputRgb value={0,0,0}; void write(OutputRgb color) override { value=color; } };
void setup() {
  Serial.begin(115200); LightingEngine e;
  check(!validProvisioningSecret(nullptr) && !validProvisioningSecret("short") &&
        !validProvisioningSecret("XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX") &&
        validProvisioningSecret("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
        "provisioning secret format");
#if defined(EUPHORIA_ENABLE_BLE_PROVISIONING) && EUPHORIA_ENABLE_BLE_PROVISIONING
  SecureBleProvisioning ble;
  check(!ble.begin(nullptr, nullptr), "BLE refuses missing identity");
#endif
  check(!e.state().power && e.render(0).r==0,"starts off");
  check(!e.setBrightness(-1,0) && !e.setBrightness(101,0),"rejects invalid brightness");
  check(e.setBrightness(80,0),"accepts brightness"); e.setPower(true,0);
  check(fabsf(e.render(300).r-102.0f)<0.1f,"power fade midpoint");
  Frame before=e.render(300); e.setColor({255,0,0},300,true); Frame after=e.render(300);
  check(fabsf(before.g-after.g)<0.01f,"interrupted transition continuous");
  check(e.render(1300).g<0.01f && e.render(1300).r>203.0f,"scene target");
  e.setBrightness(0,1300); e.setPower(false,1450); e.setPower(true,1950);
  check(e.state().brightness==80,"restores nonzero brightness"); e.setPower(false,2550);
  check(e.render(3050).r==0,"power fade reaches black");
  LightingEngine wrap; wrap.setPower(true,0xffffff00u); check(wrap.render(0x2cu).r>0,"timer wrap");
  check(!e.setEffect(Effect::Pulse,999,3100) && !e.setEffect(Effect(255),2000,3100),"rejects invalid effect");
  e.setPower(true,3100); e.setEffect(Effect::Pulse,2000,3700);
  check(e.render(4700).r < e.render(5700).r,"pulse modulation");
  MemoryStore mem; CaptureSink sink; Controller c(mem,sink); c.brightness(60,0); c.power(true,100); c.color({255,0,0},200);
  c.tick(2199); check(mem.writes==0,"persistence coalesces"); c.tick(2200); check(mem.writes==1,"persistence saves after quiet period");
  check(sink.value.r>0 && sink.value.g==0,"driver receives rendered colour");
  check(gammaCorrect({127.5f,0,255}).r < 100 && gammaCorrect({0,0,255}).b==255,"gamma correction");
  LightingEngine powerOn;
  powerOn.configureTransitions(250);
  State saved=powerOn.state(); saved.power=true;
  check(powerOn.restore(saved,0,2) && powerOn.state().power && powerOn.render(125).r>0 && powerOn.render(125).r<powerOn.render(250).r,"restore previous power uses configured transition");
  check(powerOn.restore(saved,300,0) && !powerOn.state().power,"stay off overrides saved power");
  saved.power=false;
  check(powerOn.restore(saved,600,1) && powerOn.state().power,"turn on overrides saved power");
  Controller restored(mem,sink); check(restored.load(0) && !restored.state().power && restored.state().brightness==60,"restore validates and starts off");
  mem.data[6]^=1; Controller corrupt(mem,sink); check(!corrupt.load(0) && !corrupt.state().power,"corrupt state rejected");
  MemoryStore retry; CaptureSink sink2; Controller failed(retry,sink2); failed.brightness(70,0); retry.fail=true;
  check(!failed.tick(2000),"write failure reported"); retry.fail=false; check(failed.tick(2001) && retry.writes==1,"retry is rate limited"); check(failed.tick(4000) && retry.writes==2,"failed write retried");
  PreferencesStore nvs("eu-p3-test"); CaptureSink nvsSink; Controller nvsWriter(nvs,nvsSink); nvsWriter.brightness(37,0); check(nvsWriter.tick(2000),"NVS write"); Controller nvsReader(nvs,nvsSink); check(nvsReader.load(0) && nvsReader.state().brightness==37 && !nvsReader.state().power,"NVS round trip"); Preferences cleanup; if(cleanup.begin("eu-p3-test",false)) { cleanup.remove("state-v1"); cleanup.end(); }
  static MemorySceneStore sceneStore; static SceneRepository scenes(sceneStore); static SceneRepository sceneReload(sceneStore);
  Scene scene={"relax","Relax",{true,35,35,{100,50,10},Effect::Static,2000}};
  check(scenes.load() && scenes.create(scene) && !scenes.create(scene),"scene create and duplicate rejection");
  check(sceneReload.load() && sceneReload.count()==1 && sceneReload.get(0)->state.brightness==35,"scene storage round trip");
  scene.state.brightness=65; check(scenes.update(scene),"scene update");
  CaptureSink sceneSink; MemoryStore lightStore; Controller sceneController(lightStore,sceneSink);
  check(scenes.apply("relax",sceneController,500) && sceneController.state().brightness==65 && sceneController.state().power,"scene atomic application");
  sceneStore.fail=true; check(!scenes.remove("relax") && scenes.count()==1,"scene write failure preserves memory");
  sceneStore.fail=false; check(scenes.remove("relax") && scenes.count()==0 && !scenes.apply("relax",sceneController,600),"scene removal");
  sceneStore.data[0]^=1; check(!sceneReload.load() && sceneReload.count()==0 && !sceneReload.create(scene),"scene corrupt storage rejected without overwrite");
  static PreferencesSceneStore nvsScenes("eu-scene-test"); static SceneRepository nvsSceneWriter(nvsScenes); static SceneRepository nvsSceneReader(nvsScenes);
  check(nvsSceneWriter.load() && nvsSceneWriter.create(scene) && nvsSceneReader.load() && nvsSceneReader.count()==1,"scene NVS round trip");
  Preferences sceneCleanup; if(sceneCleanup.begin("eu-scene-test",false)) { sceneCleanup.remove("scenes-v1"); sceneCleanup.end(); }
  MemoryStore serviceStore; CaptureSink serviceSink; Controller serviceController(serviceStore,serviceSink); StateService service(serviceController); StateSnapshot snapshot;
  StateCommand cmd={"550e8400-e29b-41d4-a716-446655440000",uint8_t(SetPower|SetBrightness),true,42,{0,0,0},Effect::Static,2000};
  check(service.apply(cmd,0,snapshot)==CommandResult::Applied && snapshot.revision==1 && snapshot.state.power && snapshot.state.brightness==42,"state command applied atomically");
  check(service.apply(cmd,1,snapshot)==CommandResult::Duplicate && snapshot.revision==1,"state command deduplicated");
  cmd.brightness=43; check(service.apply(cmd,2,snapshot)==CommandResult::Conflict && service.snapshot().state.brightness==42,"command ID conflict rejected");
  cmd.id[0]='x'; check(service.apply(cmd,3,snapshot)==CommandResult::Invalid && service.snapshot().revision==1,"invalid command leaves state unchanged");
  Preferences sceneCycle; bool sceneArmed=false;
  if(sceneCycle.begin("eu-sc-cycle",false)) { sceneArmed=sceneCycle.getBool("armed",false); sceneCycle.end(); }
  static PreferencesSceneStore cycleSceneStore("eu-sc-cycle"); static SceneRepository cycleScenes(cycleSceneStore);
  if(!sceneArmed) {
    bool saved=cycleScenes.load() && cycleScenes.create(scene); bool marked=false;
    if(sceneCycle.begin("eu-sc-cycle",false)) { marked=sceneCycle.putBool("armed",true)>0; sceneCycle.end(); }
    check(saved && marked,"scene reboot test armed");
  } else {
    check(cycleScenes.load() && cycleScenes.count()==1 && cycleScenes.get(0)->state.brightness==65,"scene persists across reboot");
    if(sceneCycle.begin("eu-sc-cycle",false)) { sceneCycle.remove("scenes-v1"); sceneCycle.remove("armed"); sceneCycle.end(); }
  }
  StateCommand parsed={}; const char* goodPatch="{\"brightness\":0,\"color\":{\"r\":255,\"g\":2,\"b\":3}}";
  check(parseStatePatch(goodPatch,strlen(goodPatch),parsed) && parsed.brightness==0 && parsed.color.r==255,"HTTPS patch parser accepts valid zero");
  const char* badPatch="{\"brightness\":55,\"unexpected\":true}";
  check(!parseStatePatch(badPatch,strlen(badPatch),parsed),"HTTPS patch parser rejects unknown fields");
  ControlVerifier noKey; StateHttpsServer https(service,noKey); check(!https.start(nullptr,0,nullptr,0,"boot",443),"HTTPS refuses missing identity");
  static MemorySceneStore apiSceneStore; static SceneRepository apiScenes(apiSceneStore); static MemoryStore apiLightStore; static CaptureSink apiSink; static Controller apiController(apiLightStore,apiSink); static StateService apiState(apiController); static SceneApi api(apiScenes,apiState); static char apiOut[8192];
  const char* sceneBody="{\"id\":\"focus\",\"name\":\"Focus\",\"power\":true,\"brightness\":50,\"color\":{\"r\":1,\"g\":2,\"b\":3},\"effect\":{\"name\":\"static\",\"periodMs\":2000}}";
  const char* c1="550e8400-e29b-41d4-a716-446655440001"; const char* c2="550e8400-e29b-41d4-a716-446655440002"; const char* c3="550e8400-e29b-41d4-a716-446655440003"; const char* c4="550e8400-e29b-41d4-a716-446655440004";
  check(apiScenes.load(),"scene API storage ready");
  SceneApiResult cr=api.execute("POST","/v1/scenes",c1,sceneBody,strlen(sceneBody),0,"boot-a",apiOut,sizeof(apiOut));
  SceneApiResult again=api.execute("POST","/v1/scenes",c1,sceneBody,strlen(sceneBody),0,"boot-a",apiOut,sizeof(apiOut));
  check(cr.status==201 && again.status==201 && apiScenes.count()==1,"scene API create retry idempotent");
  const char* changed="{}"; check(api.execute("POST","/v1/scenes",c1,changed,strlen(changed),0,"boot-a",apiOut,sizeof(apiOut)).status==409,"scene API command conflict");
  check(api.execute("GET","/v1/scenes",nullptr,nullptr,0,0,"boot-a",apiOut,sizeof(apiOut)).status==200 && strstr(apiOut,"focus"),"scene API list");
  check(api.execute("PUT","/v1/scenes/focus",c2,sceneBody,strlen(sceneBody),0,"boot-a",apiOut,sizeof(apiOut)).status==200,"scene API update");
  SceneApiResult applied=api.execute("POST","/v1/scenes/focus/apply",c3,nullptr,0,100,"boot-a",apiOut,sizeof(apiOut));
  check(applied.status==200 && applied.stateChanged && applied.snapshot.revision==1 && strstr(apiOut,"boot-a"),"scene API apply");
  SceneApiResult repeated=api.execute("POST","/v1/scenes/focus/apply",c3,nullptr,0,200,"boot-a",apiOut,sizeof(apiOut));
  check(repeated.status==200 && !repeated.stateChanged && repeated.snapshot.revision==1,"scene API apply retry");
  check(api.execute("DELETE","/v1/scenes/focus",c4,nullptr,0,300,"boot-a",apiOut,sizeof(apiOut)).status==204 && apiScenes.count()==0,"scene API delete");
  check(api.execute("DELETE","/v1/scenes/focus",c4,nullptr,0,400,"boot-a",apiOut,sizeof(apiOut)).status==204,"scene API delete retry");
  SetupGate setup;
  check(!setup.begin(false,0) && !setup.beginJoin(0),"setup refuses insecure or unauthenticated path");
  check(setup.begin(true,0) && setup.authenticated(1) && setup.beginJoin(2),"setup requires authenticated session");
  check(setup.joinFailed(3) && !setup.retry(1002) && setup.retry(1003),"setup retry backoff");
  check(setup.beginJoin(1004) && !setup.joined(31004),"late join result rejected");
  setup.tick(31004); check(setup.phase()==SetupPhase::RetryWait,"join timeout enters retry");
  setup.cancel(); check(setup.phase()==SetupPhase::Idle && setup.attempts()==0,"setup cancellation");
  check(setup.begin(true,0xffffff00u),"setup restart"); setup.tick(0x0000e960u);
  check(setup.phase()==SetupPhase::Failed,"setup timeout across timer wrap");
  const uint8_t mac[6]={0x02,0x12,0x34,0x56,0x78,0x9a}; char id[13];
  const uint8_t empty[6]={0,0,0,0,0,0}; check(stableIdFromMac(mac,id) && strcmp(id,"02123456789A")==0 && !stableIdFromMac(empty,id),"stable identity validation");
  ControlVerifier auth; const char token[]="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  const uint8_t digest[32]={0xff,0xe0,0x54,0xfe,0x7a,0xe0,0xcb,0x6d,0xc6,0x5c,0x3a,0xf9,0xb6,0x1d,0x52,0x09,0xf4,0x39,0x85,0x1d,0xb4,0x3d,0x0b,0xa5,0x99,0x73,0x37,0xdf,0x15,0x46,0x68,0xeb};
  const char bad[]="baaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
  check(!auth.authorize(token,64,true),"control rejects unconfigured key");
  check(auth.configure(digest) && !auth.authorize(token,64,false),"control rejects untrusted transport");
  check(auth.authorize(token,64,true) && !auth.authorize(bad,64,true) && !auth.authorize(token,63,true),"control verifier accepts only matching valid token");
  auth.clear(); check(!auth.authorize(token,64,true),"control key removal");
  MdnsAdvertiser mdns; check(!mdns.start("02123456789A",ProductType::Lamp,443,false) && !mdns.active(),"discovery refuses inactive secure service");
  Preferences cycle; bool armed=false;
  if(cycle.begin("eu-p3-cycle",false)) { armed=cycle.getBool("armed",false); cycle.end(); }
  PreferencesStore cycleStore("eu-p3-cycle"); CaptureSink cycleSink;
  if(!armed) {
    Controller writer(cycleStore,cycleSink); writer.brightness(23,0);
    bool saved=writer.tick(2000); bool marked=false;
    if(cycle.begin("eu-p3-cycle",false)) { marked=cycle.putBool("armed",true)>0; cycle.end(); }
    check(saved && marked,"reboot test armed");
  } else {
    Controller reader(cycleStore,cycleSink);
    check(reader.load(0) && reader.state().brightness==23 && !reader.state().power,"NVS persists across reboot");
    if(cycle.begin("eu-p3-cycle",false)) { cycle.remove("state-v1"); cycle.remove("armed"); cycle.end(); }
  }
  Serial.printf("RESULT: %s (%d failures)\n",failures?"FAIL":"PASS",failures);
}
void loop() { delay(1000); }

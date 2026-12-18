#define main legacyIntegrationMain
#include "device_settings_integration.cpp"
#undef main

int main() {
  for (const bool strip:{false,true}) {
    Fixture f;
    FastLedSink leds;
    leds.begin();
    f.settings.attachStrip(leds);
    const std::string body=strip?R"({"productType":"strip"})":R"({"productType":"lamp"})";
    assert(f.call("PUT","/v1/device/settings",body)==200);
    assert(f.call("PUT","/v1/device/settings",body)==200);
    assert(f.settings.isStrip()==strip);
    assert(f.call("GET","/v1/device")==200);
    assert(f.response["productType"]==(strip?"strip":"lamp"));
    assert(supportsEffect(Effect::Meteor)==strip);
    if(strip) {
      assert(f.call("PUT","/v1/device/settings",R"({"ledCount":5})")==200);
      assert(FastLED.driver.length==5);
    }
    DeviceSettings restored(f.controller);
    assert(restored.begin(target));
    assert(restored.isStrip()==strip);
    const auto other=strip?R"({"productType":"lamp"})":R"({"productType":"strip"})";
    assert(f.call("PUT","/v1/device/settings",other)==409);
    assert(f.settings.requestFactoryReset());
    assert(flash["euph-settings"].empty());
  }
  std::cout<<"Unified product selection, retry, persistence, count and reset passed\n";
}

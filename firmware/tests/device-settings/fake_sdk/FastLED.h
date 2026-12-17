#pragma once
#include <algorithm>
#include <cstdint>
struct CRGB {
  uint8_t r,g,b;
  CRGB(uint8_t r=0,uint8_t g=0,uint8_t b=0):r(r),g(g),b(b) {}
};
struct WS2812B {};
constexpr int GRB=1;
struct CLEDController {
  CRGB* data=nullptr;
  int length=0;
  void setLeds(CRGB* pixels,int n) { data=pixels; length=n; }
};
struct FakeLED {
  CLEDController driver;
  int lastClear=0;
  template<class Chip,int Pin,int Order>
  CLEDController& addLeds(CRGB* data,int n) { driver.setLeds(data,n); return driver; }
  void setMaxPowerInVoltsAndMilliamps(int,int) {}
  void clear(bool) { lastClear=driver.length; std::fill_n(driver.data,lastClear,CRGB{}); }
  void show() {}
};
inline FakeLED FastLED;
inline void fill_solid(CRGB* data,int n,CRGB value) { std::fill_n(data,n,value); }

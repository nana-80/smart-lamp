#pragma once
#include <cstdint>
#include <map>
#include <string>
#include <vector>
#include <cstring>

inline std::map<std::string,std::map<std::string,uint32_t>> flash;
inline std::string failedErase;
inline std::map<std::string,std::map<std::string,std::vector<uint8_t>>> blobs;
class Preferences {
public:
  bool begin(const char* name, bool) { section_=name; return true; }
  void end() {}
  bool clear() { if(section_==failedErase) return false; flash.erase(section_); blobs.erase(section_); return true; }
  bool isKey(const char* key) const { return blobs[section_].count(key)!=0; }
  size_t getBytesLength(const char* key) const { return blobs[section_][key].size(); }
  size_t getBytes(const char* key, void* output, size_t capacity) const {
    const auto& value=blobs[section_][key];
    if(capacity<value.size()) return 0;
    memcpy(output,value.data(),value.size());
    return value.size();
  }
  size_t putBytes(const char* key,const void* input,size_t size) {
    const auto* bytes=static_cast<const uint8_t*>(input);
    blobs[section_][key].assign(bytes,bytes+size);
    return size;
  }
  uint32_t getUInt(const char* key, uint32_t fallback) const {
    auto section=flash.find(section_);
    if(section==flash.end()) return fallback;
    auto record=section->second.find(key);
    return record==section->second.end()?fallback:record->second;
  }
  bool getBool(const char* key, bool fallback) const { return getUInt(key,fallback)!=0; }
  size_t putUInt(const char* key, uint32_t value) { flash[section_][key]=value; return sizeof(value); }
  size_t putBool(const char* key, bool value) { flash[section_][key]=value; return 1; }
private:
  std::string section_;
};

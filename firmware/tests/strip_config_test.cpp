#include "../foundation/strip_config.h"
#include "../foundation/preferences_strip_count.h"
#include <cassert>

using namespace euphoria;

struct MemoryStore final : StripCountStore {
  uint32_t value = 0;
  bool readable = true, writable = true, corrupt = false;
  bool read(uint32_t& count) override { if (!readable) return false; count = corrupt ? value + 1 : value; return true; }
  bool write(uint32_t count) override { if (!writable) return false; value = count; return true; }
};

int main() {
  MemoryStore store;
  StripConfig config(store, {1, 120});
  assert(!config.load() && config.count() == 0);
  assert(!config.save(0) && !config.save(121));
  assert(config.save(60) && config.count() == 60);
  store.writable = false;
  assert(!config.save(30) && config.count() == 60);
  store.writable = true; store.corrupt = true;
  assert(!config.save(30) && config.count() == 60);
  store.corrupt = false;
  StripConfig restarted(store, {1, 120});
  assert(restarted.load() && restarted.count() == 30);
  assert(!validStripCount(1, {0, 120}));
  PreferencesStripCount persistent;
  StripConfig saved(persistent, {1, 120});
  assert(saved.save(100));
  StripConfig rebooted(persistent, {1, 120});
  assert(rebooted.load() && rebooted.count() == 100);
  Preferences reset;
  assert(reset.begin("euph-settings", false) && reset.clear());
  reset.end();
  assert(!rebooted.load());
}

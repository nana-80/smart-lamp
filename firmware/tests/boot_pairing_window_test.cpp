#include "../provisioning/boot_pairing_window.h"
#include <assert.h>
#include <stdint.h>
using euphoria::BootPairingWindow;
using Event = BootPairingWindow::Event;
int main() {
  BootPairingWindow gate(0, true);
  assert(gate.update(4000, true, false, true) == Event::None); // held at reset
  gate.update(4010, false, false, true); gate.update(4060, false, false, true);
  gate.update(4100, true, false, true); gate.update(4150, true, false, true);
  assert(gate.update(7149, true, false, true) == Event::None);
  assert(gate.update(7150, true, false, true) == Event::Opened);
  assert(gate.update(127149, true, false, true) == Event::None);
  assert(gate.update(127150, true, false, true) == Event::Expired);
  assert(gate.update(130200, true, false, true) == Event::None); // release to rearm
  gate.update(130210, false, false, true); gate.update(130260, false, false, true);
  gate.update(130300, true, false, true); gate.update(130350, true, false, true);
  assert(gate.update(133350, true, true, true) == Event::None); // owned
  assert(gate.update(136350, true, false, true) == Event::None);
  gate.update(136400, false, false, true); gate.update(136450, false, false, true);
  gate.update(136500, true, false, true); gate.update(136550, true, false, true);
  assert(gate.update(139550, true, false, false) == Event::None); // trust unavailable
  BootPairingWindow wrap(UINT32_MAX - 200, false);
  wrap.update(UINT32_MAX - 100, false, false, true);
  wrap.update(UINT32_MAX - 90, true, false, true);
  wrap.update(UINT32_MAX - 40, true, false, true);
  assert(wrap.update(2959, true, false, true) == Event::Opened);
  wrap.close(); assert(!wrap.isOpen());
}

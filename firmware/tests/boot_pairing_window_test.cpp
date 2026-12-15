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
  gate.update(7200, false, false, true); gate.update(7250, false, false, true);
  assert(gate.update(127149, false, false, true) == Event::None);
  assert(gate.update(127150, false, false, true) == Event::Expired);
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
  BootPairingWindow reset(0, false);
  reset.update(60, false, true, true);
  reset.update(100, true, true, true); reset.update(150, true, true, true);
  assert(reset.update(3149, true, true, true) == Event::None);
  assert(reset.update(3150, true, true, true) == Event::None);
  assert(reset.update(10149, true, true, true) == Event::None);
  assert(reset.update(10150, true, true, true) == Event::FactoryReset);
  assert(reset.update(11150, true, true, true) == Event::None);
  BootPairingWindow unowned(0, false);
  unowned.update(60, false, false, true);
  unowned.update(100, true, false, true); unowned.update(150, true, false, true);
  assert(unowned.update(3150, true, false, true) == Event::Opened);
  assert(unowned.update(10150, true, false, true) == Event::FactoryReset);
}

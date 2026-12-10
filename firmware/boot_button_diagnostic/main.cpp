// Diagnostic only: reports GPIO0 transitions and simulated window timing.
// This image does not provide BLE provisioning, modify ownership, or drive LEDs.
#include <Arduino.h>
#include "../provisioning/boot_pairing_window.h"
#include <new>

using euphoria::BootPairingWindow;
static constexpr uint8_t kBootPin = 0;
alignas(BootPairingWindow) static unsigned char windowStorage[sizeof(BootPairingWindow)];
static BootPairingWindow* window = nullptr;
static bool previous = false;

void setup() {
  Serial.begin(115200);
  pinMode(kBootPin, INPUT_PULLUP);
  previous = digitalRead(kBootPin) == LOW;
  window = new (windowStorage) BootPairingWindow(millis(), previous);
  Serial.println("BOOT_DIAGNOSTIC_READY");
}

void loop() {
  bool pressed = digitalRead(kBootPin) == LOW;
  if (pressed != previous) {
    previous = pressed;
    Serial.println(pressed ? "GPIO0_LOW" : "GPIO0_HIGH");
  }
  // Diagnostic simulation only: no BLE service or ownership is changed.
  const auto event = window->update(millis(), pressed, false, true);
  if (event == BootPairingWindow::Event::Opened) Serial.println("SIMULATED_WINDOW_OPEN");
  else if (event == BootPairingWindow::Event::Expired) Serial.println("SIMULATED_WINDOW_EXPIRED");
  delay(10);
}

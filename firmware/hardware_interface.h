#ifndef HARDWARE_INTERFACE_H
#define HARDWARE_INTERFACE_H

#include <Arduino.h>
#include <FastLED.h>

#define LED_DATA_PIN  4      // GPIO25 for WS2812B data line
#define NUM_LEDS      30      // Number of LEDs in the strip (adjust as needed)

// Optional: Power control pin (relay or MOSFET)
#define POWER_PIN   32    // GPIO32 for power control (optional)

// Optional: Button or sensor pins
#define BUTTON_PIN  33    // GPIO33 for physical button (optional)

// Device identification functions
String get_device_id();
String get_local_ip();

void hardware_init();

// Local lamp control functions
void setLampPowerLocal(bool on);
void setLampBrightnessLocal(uint8_t brightness); // 0-100
void setLampColorLocal(uint8_t r, uint8_t g, uint8_t b);
void applyColorToLEDs();
bool getLampPowerStateLocal();

#endif

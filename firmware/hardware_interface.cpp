#include "hardware_interface.h"
#include <WiFi.h>
#include <FastLED.h>

CRGB leds[NUM_LEDS];

static bool lampPowerState = false;
bool getLampPowerStateLocal() {
    
    return lampPowerState;
}
static uint8_t currentBrightness = 50;
static CRGB currentColor = CRGB::White;

void hardware_init() {
    FastLED.addLeds<WS2812B, LED_DATA_PIN, GRB>(leds, NUM_LEDS);
    FastLED.setBrightness(255); // Let FastLED handle brightness
    FastLED.clear();
    FastLED.show();
    
    pinMode(POWER_PIN, OUTPUT);
    digitalWrite(POWER_PIN, LOW);
    
    pinMode(BUTTON_PIN, INPUT_PULLUP);
    
    setLampPowerLocal(false);
    
    Serial.println("Hardware initialized - WS2812B LED strip ready (FastLED)");
}

String get_device_id() {
    uint8_t mac[6];
    WiFi.macAddress(mac);
    char deviceId[18];
    snprintf(deviceId, sizeof(deviceId), "%02X%02X%02X%02X%02X%02X",
             mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]);
    return String(deviceId);
}

String get_local_ip() {
    return WiFi.localIP().toString();
}

void setLampPowerLocal(bool on) {
    lampPowerState = on;
    Serial.printf("Setting lamp power: %s\n", on ? "ON" : "OFF");
    
    digitalWrite(POWER_PIN, on ? HIGH : LOW);
    
    if (on) {
        applyColorToLEDs(); // Apply current color and brightness
    } else {
        FastLED.clear();
        FastLED.show();
    }
}

void setLampBrightnessLocal(uint8_t brightness) {
    currentBrightness = constrain(brightness, 0, 100);
    Serial.printf("Setting lamp brightness: %d\n", currentBrightness);
    
    // Let FastLED handle brightness scaling
    uint8_t fastLEDBrightness = map(currentBrightness, 0, 100, 0, 255);
    FastLED.setBrightness(fastLEDBrightness);
    
    if (lampPowerState) {
        applyColorToLEDs();
    }
}

void setLampColorLocal(uint8_t r, uint8_t g, uint8_t b) {
    // Store the original color (not scaled)
    currentColor = CRGB(r, g, b);
    
    Serial.printf("Setting lamp color: R=%d G=%d B=%d\n", r, g, b);
    
    if (lampPowerState) {
        applyColorToLEDs();
    }
}

// New helper function to apply color with brightness
void applyColorToLEDs() {
    // Apply the color directly - FastLED will handle brightness
    for (int i = 0; i < NUM_LEDS; i++) {
        leds[i] = currentColor;
    }
    
    // Add power limiting for 3.3V power supply
    if (currentColor.r + currentColor.g + currentColor.b > 400) {
        Serial.println("⚠️  High power color detected - limiting brightness");
        FastLED.setBrightness(map(currentBrightness, 0, 100, 0, 150)); // Max 150/255 for power safety
    } else {
        FastLED.setBrightness(map(currentBrightness, 0, 100, 0, 255));
    }
    
    FastLED.show();
    Serial.printf("✅ LEDs updated - Color: [%d,%d,%d], Brightness: %d%%\n", 
                  currentColor.r, currentColor.g, currentColor.b, currentBrightness);
}
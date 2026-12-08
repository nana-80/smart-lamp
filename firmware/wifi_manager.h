#ifndef WIFI_MANAGER_H
#define WIFI_MANAGER_H

#include <WiFi.h>
#include <Preferences.h>
#include "hardware_interface.h" 


// === WiFi Configuration Structure ===
struct WiFiConfig {
    String ssid;
    String password;
    String resetPassword;
    bool configured;
};

// === Preferences Keys ===
#define PREF_NAMESPACE "wifi_config"
#define PREF_KEY_SSID "ssid"
#define PREF_KEY_PASSWORD "password"
#define PREF_KEY_RESET_PWD "reset_pwd"
#define PREF_KEY_CONFIGURED "configured"

// === AP Configuration ===
#define AP_SSID_PREFIX "AkroLamp-"
// Legacy firmware requires an explicitly supplied device-specific password.
// Do not put device credentials in source control.
#ifndef AP_PASSWORD
#error "Define a unique AP_PASSWORD outside source control before building legacy firmware"
#endif
#define AP_CHANNEL 1
#define AP_MAX_CONNECTIONS 4
#define AP_LOCAL_IP IPAddress(192, 168, 4, 1)
#define AP_GATEWAY IPAddress(192, 168, 4, 1)
#define AP_SUBNET IPAddress(255, 255, 255, 0)



// === Function declarations ===
void setupWiFi();                          // Handles initial WiFi connection (STA or AP)
void handleWiFiLoop();                     // Keeps connection alive or retries when disconnected
bool isWiFiConnected();                    // Returns true if WiFi is connected in STA mode
bool isAPModeActive();                     // Returns true if AP mode is active
void connectToWiFi();
String getAPSSID();                        // Returns the AP SSID
void reconnectWiFi();                      // Called internally when connection drops
void startAPMode();                        // Start AP mode for onboarding
void stopAPMode();                         // Stop AP mode
bool saveWiFiCredentials(const String& ssid, const String& password, const String& resetPassword);
bool resetWiFiCredentials();               // Clear WiFi credentials (factory reset)
WiFiConfig loadWiFiConfig();               // Load WiFi config from Preferences
String generateDeviceId();                 // Generate device ID from MAC
String getMDNSName();                      // Get mDNS service name
void startMDNS(const String& serviceName); // Start mDNS service
void stopMDNS();                           // Stop mDNS service
bool validateResetPassword(const String& password); // Validate reset password

#endif

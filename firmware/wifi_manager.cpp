#include "wifi_manager.h"

// Global WiFi configuration
WiFiConfig wifiConfig;
Preferences preferences;
bool apModeActive = false;

// Connection timeout in milliseconds
const unsigned long WIFI_TIMEOUT = 20000;
const unsigned long RECONNECT_INTERVAL = 30000;
unsigned long lastReconnectAttempt = 0;

void setupWiFi() {
    Serial.println("\n[WiFi] Initializing WiFi...");
    
    // Load saved configuration
    wifiConfig = loadWiFiConfig();
    
    if (wifiConfig.configured && !wifiConfig.ssid.isEmpty()) {
        Serial.println("[WiFi] Saved configuration found");
        Serial.print("[WiFi] SSID: ");
        Serial.println(wifiConfig.ssid);
        
        // Try to connect to saved network
        connectToWiFi();
    } else {
        Serial.println("[WiFi] No saved configuration, starting AP mode");
        startAPMode();
    }
}

void connectToWiFi() {
    Serial.println("[WiFi] Connecting to saved network...");
    
    // Keep AP mode running while connecting
    WiFi.mode(WIFI_AP_STA);  // ← CRITICAL: Both AP and STA
    
    WiFi.begin(wifiConfig.ssid.c_str(), wifiConfig.password.c_str());
    
    unsigned long startAttempt = millis();
    
    while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < WIFI_TIMEOUT) {
        delay(500);
        Serial.print(".");
    }
    
    Serial.println();
    
    if (WiFi.status() == WL_CONNECTED) {
        Serial.println("[WiFi] Connected successfully!");
        Serial.print("[WiFi] IP Address: ");
        Serial.println(WiFi.localIP());
        Serial.print("[WiFi] Signal Strength (RSSI): ");
        Serial.print(WiFi.RSSI());
        Serial.println(" dBm");
        
        // ⚠️ KEEP AP MODE RUNNING - DON'T STOP IT
        // AP remains active so user can still connect
        Serial.println("[WiFi] AP mode remains active for configuration");
    } else {
        Serial.println("[WiFi] Connection failed! AP mode remains active.");
        // AP is already running (WIFI_AP_STA)
    }
}


void startAPMode() {
    Serial.println("[WiFi] Starting AP mode...");
    
    String apSSID = AP_SSID_PREFIX + generateDeviceId().substring(0, 4);
    
    WiFi.mode(WIFI_AP);  // Start as pure AP first
    WiFi.softAPConfig(AP_LOCAL_IP, AP_GATEWAY, AP_SUBNET);
    
    if (WiFi.softAP(apSSID.c_str(), AP_PASSWORD, AP_CHANNEL, false, AP_MAX_CONNECTIONS)) {
        apModeActive = true;
        Serial.println("[WiFi] AP Mode Started");
        Serial.print("[WiFi] AP SSID: ");
        Serial.println(apSSID);
        Serial.print("[WiFi] AP IP Address: ");
        Serial.println(WiFi.softAPIP());
        
        // Switch to AP+STA mode for when WiFi connects
        WiFi.mode(WIFI_AP_STA);
    } else {
        Serial.println("[WiFi] Failed to start AP mode!");
    }
}

void stopAPMode() {
    if (apModeActive) {
        Serial.println("[WiFi] Stopping AP mode...");
        WiFi.softAPdisconnect(true);
        apModeActive = false;
        WiFi.mode(WIFI_STA);
        Serial.println("[WiFi] AP mode stopped");
    }
}

void handleWiFiLoop() {
    // Only handle reconnection if we're in STA mode and have credentials
    if (wifiConfig.configured && !apModeActive) {
        if (WiFi.status() != WL_CONNECTED) {
            unsigned long now = millis();
            
            if (now - lastReconnectAttempt >= RECONNECT_INTERVAL) {
                lastReconnectAttempt = now;
                Serial.println("[WiFi] Connection lost. Attempting to reconnect...");
                
                // Stop any active AP mode before reconnecting
                stopAPMode();
                reconnectWiFi();
            }
        }
    }
}

void reconnectWiFi() {
    Serial.println("[WiFi] Reconnecting...");
    
    WiFi.disconnect();
    delay(1000);
    
    WiFi.begin(wifiConfig.ssid.c_str(), wifiConfig.password.c_str());
    
    unsigned long startAttempt = millis();
    
    while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < WIFI_TIMEOUT) {
        delay(500);
        Serial.print(".");
    }
    
    Serial.println();
    
    if (WiFi.status() == WL_CONNECTED) {
        Serial.println("[WiFi] Reconnected successfully!");
        Serial.print("[WiFi] IP Address: ");
        Serial.println(WiFi.localIP());
    } else {
        Serial.println("[WiFi] Reconnection failed. Starting AP mode...");
        startAPMode();
    }
}

bool isWiFiConnected() {
    return WiFi.status() == WL_CONNECTED;
}

bool isAPModeActive() {
    return apModeActive;
}


String getAPSSID() {
    if (apModeActive) {
        return AP_SSID_PREFIX + generateDeviceId().substring(0, 4);
    }
    return "";
}

bool saveWiFiCredentials(const String& ssid, const String& password, const String& resetPassword) {
    Serial.println("[WiFi] Saving credentials...");
    
    preferences.begin(PREF_NAMESPACE, false);
    
    preferences.putString(PREF_KEY_SSID, ssid);
    preferences.putString(PREF_KEY_PASSWORD, password);
    preferences.putString(PREF_KEY_RESET_PWD, resetPassword);
    preferences.putBool(PREF_KEY_CONFIGURED, true);
    
    preferences.end();
    
    // Update in-memory config
    wifiConfig.ssid = ssid;
    wifiConfig.password = password;
    wifiConfig.resetPassword = resetPassword;
    wifiConfig.configured = true;
    
    Serial.println("[WiFi] Credentials saved successfully");
    return true;
}

bool resetWiFiCredentials() {
    Serial.println("[WiFi] Resetting credentials...");
    
    preferences.begin(PREF_NAMESPACE, false);
    
    preferences.remove(PREF_KEY_SSID);
    preferences.remove(PREF_KEY_PASSWORD);
    preferences.remove(PREF_KEY_RESET_PWD);
    preferences.putBool(PREF_KEY_CONFIGURED, false);
    
    preferences.end();
    
    // Update in-memory config
    wifiConfig.ssid = "";
    wifiConfig.password = "";
    wifiConfig.resetPassword = "";
    wifiConfig.configured = false;
    
    // Stop STA mode and ensure AP mode is active
    WiFi.disconnect(true);
    delay(1000);
    
    if (!apModeActive) {
        startAPMode();
    }
    
    Serial.println("[WiFi] Credentials reset. Device is in AP mode.");
    return true;
}

WiFiConfig loadWiFiConfig() {
    WiFiConfig config;
    
    preferences.begin(PREF_NAMESPACE, true);  // Read-only mode
    
    config.ssid = preferences.getString(PREF_KEY_SSID, "");
    config.password = preferences.getString(PREF_KEY_PASSWORD, "");
    config.resetPassword = preferences.getString(PREF_KEY_RESET_PWD, "");
    config.configured = preferences.getBool(PREF_KEY_CONFIGURED, false);
    
    preferences.end();
    
    return config;
}

String generateDeviceId() {
    return get_device_id();
}



bool validateResetPassword(const String& password) {
    return password == wifiConfig.resetPassword;
}
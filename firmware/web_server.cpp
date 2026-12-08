#include "web_server.h"
#include "json_utils.h"
#include <ArduinoJson.h>
#include <ESPAsyncWebServer.h>

AsyncWebServer server(80);

WebServerHandler::WebServerHandler() {}

void WebServerHandler::begin() {
    // CORS headers
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Origin", "*");
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    DefaultHeaders::Instance().addHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    
    setupRoutes();
    server.begin();
    Serial.println("Web server started");
}

void WebServerHandler::setupRoutes() {
    // Handle OPTIONS for CORS preflight
    server.onNotFound([this](AsyncWebServerRequest *request) {
        if (request->method() == HTTP_OPTIONS) {
            request->send(200);
        } else {
            handleNotFound(request);
        }
    });
    
    // Root - serve onboarding page if in AP mode, otherwise device info
    server.on("/", HTTP_GET, [](AsyncWebServerRequest *request) {
        if (isAPModeActive() || !isWiFiConnected()) {
            // Serve onboarding page
            if (LittleFS.exists("/index.html")) {
                AsyncWebServerResponse *response = request->beginResponse(LittleFS, "/index.html", "text/html");
                request->send(response);
            } else {
                request->send(200, "text/plain", "SmartLamp Backend Active - Onboarding page missing");
            }
        } else {
            // Device is connected to WiFi, show device info
            request->send(200, "text/plain", "SmartLamp Backend Active - Connected to WiFi");
        }
    });
    
    // Serve static files from LittleFS (for onboarding page assets)
    server.on("^\\/(.+)$", HTTP_GET, [this](AsyncWebServerRequest *request) {
        String path = request->url();
        
        // Remove query parameters if present
        int queryIndex = path.indexOf('?');
        if (queryIndex != -1) {
            path = path.substring(0, queryIndex);
        }
        
        // Default to index.html for root paths
        if (path == "/") {
            path = "/index.html";
        }
        
        // Check if file exists
        if (LittleFS.exists(path)) {
            String contentType = getContentType(path);
            serveStaticFile(request, path, contentType);
        } else {
            request->send(404, "text/plain", "File not found: " + path);
        }
    });
    
    // === New API Endpoints for Onboarding ===
    
    // Get device info (for onboarding page)
   server.on("/api/device/info", HTTP_GET, [](AsyncWebServerRequest *request) {
            DynamicJsonDocument doc(256);
            
            doc["id"] = generateDeviceId();
            doc["apMode"] = isAPModeActive();
            doc["wifiConfigured"] = loadWiFiConfig().configured;
            
            // ONLY return STA IP if connected to WiFi
            if (isWiFiConnected()) {
                doc["ip"] = get_local_ip();  // e.g., "192.168.1.100"
            } else {
                doc["ip"] = "Not Connected";  // Don't show AP IP
            }
            
            if (isAPModeActive()) {
                doc["apSsid"] = getAPSSID();
            }
            
            String response;
            serializeJson(doc, response);
            request->send(200, "application/json", response);
    });
        
        // Setup WiFi credentials
        server.on("/api/wifi/setup", HTTP_POST, [](AsyncWebServerRequest *request) {
        // Handle CORS preflight
        if (request->method() == HTTP_OPTIONS) {
            request->send(200);
            return;
        }
        
        // Check if we're in AP mode
        if (!isAPModeActive() && isWiFiConnected()) {
            request->send(400, "application/json", JsonUtils::makeError("Device already configured"));
            return;
        }
        
        // Check content type
        if (request->contentType() != "application/json") {
            request->send(400, "application/json", JsonUtils::makeError("Content-Type must be application/json"));
            return;
        }
        
        // Use the onBody handler properly
    }, NULL, [](AsyncWebServerRequest *request, uint8_t *data, size_t len, size_t index, size_t total) {
        // This is where we get the body data
        static String requestBody;
        
        if (index == 0) {
            requestBody = "";
        }
        
        // Append chunk
        for (size_t i = 0; i < len; i++) {
            requestBody += (char)data[i];
        }
        
        // If this is the last chunk, process it
        if (index + len == total) {
            Serial.println("📥 Received body: " + requestBody);
            
            DynamicJsonDocument doc(512);
            DeserializationError error = deserializeJson(doc, requestBody);
            
            if (error) {
                Serial.print("❌ JSON parse error: ");
                Serial.println(error.c_str());
                request->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
                return;
            }
            
            String ssid = doc["ssid"] | "";
            String password = doc["password"] | "";
            String resetPassword = doc["resetPassword"] | "";
            
            if (ssid.isEmpty() || password.isEmpty() || resetPassword.isEmpty()) {
                request->send(400, "application/json", JsonUtils::makeError("Missing required fields"));
                return;
            }
            
            // Save credentials
            if (saveWiFiCredentials(ssid, password, resetPassword)) {
                DynamicJsonDocument responseDoc(256);
                responseDoc["success"] = true;
                responseDoc["message"] = "Credentials saved. Connecting to WiFi...";
                
                String response;
                serializeJson(responseDoc, response);
                request->send(200, "application/json", response);
                
                // Attempt to connect to new network
                connectToWiFi();
            } else {
                request->send(500, "application/json", JsonUtils::makeError("Failed to save credentials"));
            }
        }
    });
    
    // Get WiFi status (for onboarding page polling)
    server.on("/api/wifi/status", HTTP_GET, [](AsyncWebServerRequest *request) {
        DynamicJsonDocument doc(256);
        
        if (isWiFiConnected()) {
            doc["status"] = "connected";
            doc["ssid"] = WiFi.SSID();
            doc["ip"] = WiFi.localIP().toString();
            doc["rssi"] = WiFi.RSSI();
        } else if (isAPModeActive()) {
            doc["status"] = "ap_mode";
            doc["apSsid"] = getAPSSID();
            doc["apIp"] = WiFi.softAPIP().toString();
        } else if (loadWiFiConfig().configured) {
            doc["status"] = "connecting";
        } else {
            doc["status"] = "not_configured";
        }
        
        String response;
        serializeJson(doc, response);
        request->send(200, "application/json", response);
    });
    
    // Reset device (password protected)
    server.on("/api/device/reset", HTTP_POST, [](AsyncWebServerRequest *request) {
        // Handle CORS preflight
        if (request->method() == HTTP_OPTIONS) {
            request->send(200);
            return;
        }
        
        if (request->contentType() != "application/json") {
            request->send(400, "application/json", JsonUtils::makeError("Content-Type must be application/json"));
            return;
        }
        
        // Parse JSON body
        DynamicJsonDocument doc(256);
        DeserializationError error = deserializeJson(doc, request->arg("plain"));
        
        if (error) {
            request->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));
            return;
        }
        
        String password = doc["password"] | "";
        
        if (password.isEmpty()) {
            request->send(400, "application/json", JsonUtils::makeError("Password required"));
            return;
        }
        
        // Validate reset password
        if (!validateResetPassword(password)) {
            request->send(401, "application/json", JsonUtils::makeError("Invalid reset password"));
            return;
        }
        
        // Reset device
        if (resetWiFiCredentials()) {
            DynamicJsonDocument responseDoc(256);
            responseDoc["success"] = true;
            responseDoc["message"] = "Device reset successful. Rebooting...";
            
            String response;
            serializeJson(responseDoc, response);
            request->send(200, "application/json", response);
            
            // Delay to allow response to be sent
            delay(1000);
            
            // Restart ESP (optional)
            ESP.restart();
        } else {
            request->send(500, "application/json", JsonUtils::makeError("Reset failed"));
        }
    });
    
    // Existing API endpoints (unchanged)
    server.on("/api/wifi/info", HTTP_GET, [](AsyncWebServerRequest *request) {
        DynamicJsonDocument doc(256);
        doc["ssid"] = WiFi.SSID();
        doc["ip"] = get_local_ip();
        doc["apMode"] = isAPModeActive();
        doc["connected"] = isWiFiConnected();
        doc["id"] = generateDeviceId();
        
        String response;
        serializeJson(doc, response);
        request->send(200, "application/json", response);
    });
}

void WebServerHandler::handleNotFound(AsyncWebServerRequest *request) {
    request->send(404, "application/json", JsonUtils::makeError("Not found"));
}

void WebServerHandler::serveStaticFile(AsyncWebServerRequest *request, const String& path, const String& contentType) {
    AsyncWebServerResponse *response = request->beginResponse(LittleFS, path, contentType);
    
    // Add cache control headers
    if (path.endsWith(".html")) {
        response->addHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        response->addHeader("Pragma", "no-cache");
        response->addHeader("Expires", "-1");
    } else {
        // Cache CSS/JS for 1 hour
        response->addHeader("Cache-Control", "public, max-age=3600");
    }
    
    request->send(response);
}

String WebServerHandler::getContentType(const String& filename) {
    if (filename.endsWith(".html")) return "text/html";
    if (filename.endsWith(".css")) return "text/css";
    if (filename.endsWith(".js")) return "application/javascript";
    if (filename.endsWith(".png")) return "image/png";
    if (filename.endsWith(".jpg") || filename.endsWith(".jpeg")) return "image/jpeg";
    if (filename.endsWith(".gif")) return "image/gif";
    if (filename.endsWith(".ico")) return "image/x-icon";
    if (filename.endsWith(".svg")) return "image/svg+xml";
    if (filename.endsWith(".json")) return "application/json";
    if (filename.endsWith(".txt")) return "text/plain";
    return "application/octet-stream";
}
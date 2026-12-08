#ifndef WEB_SERVER_H
#define WEB_SERVER_H

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <LittleFS.h>
#include "lamp_controller.h"
#include "hardware_interface.h"
#include "wifi_manager.h"

extern AsyncWebServer server;

class WebServerHandler {
public:
    WebServerHandler();
    void begin();

private:
    void setupRoutes();
    void handleNotFound(AsyncWebServerRequest *request);
    void serveStaticFile(AsyncWebServerRequest *request, const String& path, const String& contentType);
    String getContentType(const String& filename);
};

#endif
#ifndef JSON_UTILS_H
#define JSON_UTILS_H

#include <Arduino.h>
#include <ArduinoJson.h>

namespace JsonUtils {
    // Converts a JSON document to String safely
    String jsonToString(DynamicJsonDocument &doc);

    // Safely parse a JSON string
    bool parseJson(const String &data, DynamicJsonDocument &doc, size_t capacity = 1024);

    // Common JSON response helper
    String makeResponse(const String &status, const String &message = "");

    // Error JSON helper
    String makeError(const String &message);
    
    // Success JSON helper
    String createSuccess(const String &message);
}

#endif

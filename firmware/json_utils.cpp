#include "json_utils.h"


namespace JsonUtils {
    String jsonToString(DynamicJsonDocument &doc) {
        String output;
        serializeJson(doc, output);
        return output;
    }

    bool parseJson(const String &data, DynamicJsonDocument &doc, size_t capacity) {
        DeserializationError error = deserializeJson(doc, data);
        return !error;
    }

    String makeResponse(const String &status, const String &message) {
        DynamicJsonDocument doc(256);
        doc["status"] = status;
        if (message.length()) doc["message"] = message;
        return jsonToString(doc);
    }

    String makeError(const String &message) {
        DynamicJsonDocument doc(256);
        doc["error"] = message;
        return jsonToString(doc);
    }
    
    String createSuccess(const String &message) {
        return makeResponse("success", message);
    }
}

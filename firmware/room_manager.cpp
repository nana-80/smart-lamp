#include "room_manager.h"
#include "json_utils.h"
#include <ArduinoJson.h>
#include <Preferences.h>


std::vector<Room> RoomManager::rooms;

void RoomManager::begin() {
    loadRooms();
    Serial.println("RoomManager initialized");
}

void RoomManager::loadRooms() {
    Preferences prefs;
    prefs.begin("roommgr", true);
    String json = prefs.getString("rooms_json", "");
    prefs.end();
    
    if (json.length() == 0) return;
    
    DynamicJsonDocument doc(2048);
    if (deserializeJson(doc, json)) return;
    
    JsonArray arr = doc.as<JsonArray>();
    for (JsonVariant v : arr) {
        Room r;
        r.name = String((const char*)v["name"]);
        r.icon = String((const char*)v["icon"]);
        JsonArray lamps = v["lampIds"].as<JsonArray>();
        for (JsonVariant lampId : lamps) {
            r.lampIds.push_back(String((const char*)lampId));
        }
        rooms.push_back(r);
    }
}

void RoomManager::saveRooms() {
    DynamicJsonDocument doc(2048);
    JsonArray arr = doc.to<JsonArray>();
    
    for (auto &room : rooms) {
        JsonObject o = arr.createNestedObject();
        o["name"] = room.name;
        o["icon"] = room.icon;
        JsonArray lamps = o.createNestedArray("lampIds");
        for (auto &lampId : room.lampIds) {
            lamps.add(lampId);
        }
    }
    
    String out;
    serializeJson(doc, out);
    
    Preferences prefs;
    prefs.begin("roommgr", false);
    prefs.putString("rooms_json", out);
    prefs.end();
}

void RoomManager::applyActionToRoom(const String &roomName, const String &action) {
    for (auto &room : rooms) {
        if (room.name == roomName) {
            Serial.printf("Applying action '%s' to room '%s'\n", action.c_str(), roomName.c_str());
            for (auto &lampId : room.lampIds) {
                Serial.printf("  -> Applying to lamp %s\n", lampId.c_str());
                // TODO: Call LampControl::applyAction(lampId, action) when integrated
            }
            return;
        }
    }
}

void RoomManager::registerEndpoints(AsyncWebServer &server) {
    
    // Get all rooms
    server.on("/api/rooms", HTTP_GET, [](AsyncWebServerRequest *req) {
        DynamicJsonDocument doc(1024);
        JsonArray arr = doc.createNestedArray("rooms");

        for (auto &room : rooms) {
            JsonObject obj = arr.createNestedObject();
            obj["name"] = room.name;
            obj["icon"] = room.icon;
            obj["lampCount"] = room.lampIds.size();
        }

        String json;
        serializeJson(doc, json);
        req->send(200, "application/json", json);
    });

    // Get specific room details
    server.on("/api/room", HTTP_GET, [](AsyncWebServerRequest *req) {
        if (!req->hasParam("name")) {
            req->send(400, "application/json", JsonUtils::makeError("Missing room name"));
            return;
        }
        String name = req->getParam("name")->value();
        DynamicJsonDocument doc(512);

        for (auto &room : rooms) {
            if (room.name == name) {
                doc["name"] = room.name;
                doc["icon"] = room.icon;
                JsonArray lampsArr = doc.createNestedArray("lamps");
                for (auto &lampId : room.lampIds)
                    lampsArr.add(lampId);
                String json;
                serializeJson(doc, json);
                req->send(200, "application/json", json);
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Room not found"));
    });

    // Add a room
    server.on("/api/room/add", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(256);
        deserializeJson(doc, (char*)data);
        String name = doc["name"];
        String icon = doc["icon"];

        Room newRoom;
        newRoom.name = name;
        newRoom.icon = icon;
        rooms.push_back(newRoom);
        saveRooms();
        req->send(200, "application/json", JsonUtils::makeResponse("success", "Room added"));
    });

    // Update room name or icon
    server.on("/api/room/update", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(256);
        deserializeJson(doc, (char*)data);
        String oldName = doc["oldName"];
        String newName = doc["newName"];
        String icon = doc["icon"];

        for (auto &room : rooms) {
            if (room.name == oldName) {
                room.name = newName;
                room.icon = icon;
                saveRooms();
                req->send(200, "application/json", JsonUtils::makeResponse("success", "Room updated"));
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Room not found"));
    });

    // Link lamp to room
    server.on("/api/room/link", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(256);
        deserializeJson(doc, (char*)data);
        String roomName = doc["room"];
        String lampId = doc["lampId"];
        for (auto &room : rooms) {
            if (room.name == roomName) {
                room.lampIds.push_back(lampId);
                saveRooms();
                req->send(200, "application/json", JsonUtils::makeResponse("success", "Lamp linked"));
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Room not found"));
    });

    // Unlink lamp from room
    server.on("/api/room/unlink", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(256);
        deserializeJson(doc, (char*)data);
        String roomName = doc["room"];
        String lampId = doc["lampId"];
        for (auto &room : rooms) {
            if (room.name == roomName) {
                room.lampIds.erase(remove(room.lampIds.begin(), room.lampIds.end(), lampId), room.lampIds.end());
                saveRooms();
                req->send(200, "application/json", JsonUtils::makeResponse("success", "Lamp unlinked"));
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Room not found"));
    });

    // Control all lamps in a room
    server.on("/api/room/control", HTTP_POST, [](AsyncWebServerRequest *req){}, NULL,
    [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t){
        DynamicJsonDocument doc(512);
        deserializeJson(doc, (char*)data);
        String roomName = doc["room"];
        String action = doc["action"];

        for (auto &room : rooms) {
            if (room.name == roomName) {
                applyActionToRoom(roomName, action);
                req->send(200, "application/json", JsonUtils::makeResponse("success", "Room control executed"));
                return;
            }
        }
        req->send(404, "application/json", JsonUtils::makeError("Room not found"));
    });
}

#include "schedule_manager.h"
#include "json_utils.h"
#include <ArduinoJson.h>
#include <WiFi.h>
#include <NTPClient.h>
#include <WiFiUdp.h>
#include "effects_manager.h"
#include <Preferences.h>

const char *SCHED_PREF_NS = "schedules";
const char *SCHED_KEY     = "schedules_json";

// NTP Client for proper time synchronization
WiFiUDP ntpUDP;
NTPClient timeClient(ntpUDP, "pool.ntp.org", 0, 60000); // 0 offset, update every 60 seconds

ScheduleManager scheduleManager;

// ------------------------------------------------------
// Constructor
// ------------------------------------------------------
ScheduleManager::ScheduleManager() {}


// ------------------------------------------------------
// Generate schedule ID
// ------------------------------------------------------
String ScheduleManager::generateScheduleId() {
    char buf[16];
    snprintf(buf, sizeof(buf), "%08lX", (unsigned long)esp_random());
    return String(buf);
}


// ------------------------------------------------------
// Convert "hh:mm AM/PM" → "HH:MM"  (24-hour)
// ------------------------------------------------------
String ScheduleManager::convertTo24Hour(const String &input) {
    if (input.length() < 4) return input;

    String t = input;
    t.trim();

    bool isPM = t.endsWith("PM") || t.endsWith("pm");
    bool isAM = t.endsWith("AM") || t.endsWith("am");

    if (isPM || isAM) {
        t = t.substring(0, t.length() - 2);
        t.trim();
    }

    int colonPos = t.indexOf(':');
    if (colonPos == -1) return input;

    String hourStr = t.substring(0, colonPos);
    String minStr = t.substring(colonPos + 1);
    
    hourStr.trim();
    minStr.trim();

    int h = hourStr.toInt();
    int m = minStr.toInt();

    if (h < 1 || h > 12 || m < 0 || m > 59) {
        return input;
    }

    if (isPM) {
        if (h != 12) h += 12;
    } else {
        if (h == 12) h = 0;
    }

    char buf[6];
    snprintf(buf, sizeof(buf), "%02d:%02d", h, m);
    return String(buf);
}


// ------------------------------------------------------
// LOAD schedules from prefs
// ------------------------------------------------------
void ScheduleManager::loadFromPrefs() {
    schedules.clear();

    Preferences prefs;
    prefs.begin(SCHED_PREF_NS, true);
    String json = prefs.getString(SCHED_KEY, "");
    prefs.end();
    if (json.length() == 0) return;

    DynamicJsonDocument doc(8192);
    if (deserializeJson(doc, json)) return;

    JsonArray arr = doc.as<JsonArray>();

    for (JsonVariant v : arr) {
        Schedule s;
        s.id = v["id"].as<String>();
        s.name = v["name"].as<String>();
        s.targetType = v["targetType"].as<String>();
        s.targetId = v["targetId"].as<String>();

        s.timeIn = convertTo24Hour(v["timeIn"] | "07:00");
        s.timeOut = convertTo24Hour(v["timeOut"] | "07:01");

        s.disableTimeOut = v["disableTimeOut"] | false;

        JsonArray rd = v["repeatDays"].as<JsonArray>();
        for (int i = 0; i < 7; i++)
            s.repeatDays[i] = (rd && i < rd.size()) ? (bool)rd[i] : false;

        s.brightness = v["brightness"] | 50;
        s.color = v["color"] | "#FFD7A6";
        s.active = v["active"] | true;

        schedules.push_back(s);
    }
}


// ------------------------------------------------------
// SAVE schedules to prefs
// ------------------------------------------------------
void ScheduleManager::persistToPrefs() {
    DynamicJsonDocument doc(8192);
    JsonArray arr = doc.to<JsonArray>();

    for (auto &s : schedules) {
        JsonObject o = arr.createNestedObject();
        o["id"] = s.id;
        o["name"] = s.name;
        o["targetType"] = s.targetType;
        o["targetId"] = s.targetId;
        o["timeIn"] = s.timeIn;
        o["timeOut"] = s.timeOut;
        o["disableTimeOut"] = s.disableTimeOut;

        JsonArray rd = o.createNestedArray("repeatDays");
        for (int i = 0; i < 7; i++)
            rd.add(s.repeatDays[i]);

        o["brightness"] = s.brightness;
        o["color"] = s.color;
        o["active"] = s.active;
    }

    Preferences prefs;
    prefs.begin(SCHED_PREF_NS, false);
    String out; serializeJson(doc, out);
    prefs.putString(SCHED_KEY, out);
    prefs.end();
}


// ------------------------------------------------------
// Add or update schedule
// ------------------------------------------------------
bool ScheduleManager::addOrUpdateSchedule(const Schedule &s) {
    int idx = -1;
    for (size_t i = 0; i < schedules.size(); ++i)
        if (schedules[i].id == s.id)
            idx = i;

    if (idx >= 0) {
        Schedule updated = s;
        schedules.erase(schedules.begin() + idx);
        schedules.push_back(updated);
    } else {
        Schedule copy = s;
        if (copy.id.length() == 0)
            copy.id = generateScheduleId();
        schedules.push_back(copy);
    }

    persistToPrefs();
    return true;
}


// ------------------------------------------------------
// Remove schedule
// ------------------------------------------------------
bool ScheduleManager::removeSchedule(const String &id) {
    for (size_t i = 0; i < schedules.size(); ++i) {
        if (schedules[i].id == id) {
            schedules.erase(schedules.begin() + i);

            for (auto it = activeScheduleForLamp.begin();
                 it != activeScheduleForLamp.end();) {

                if (it->second == id) it = activeScheduleForLamp.erase(it);
                else ++it;
            }

            persistToPrefs();
            return true;
        }
    }
    return false;
}


// ------------------------------------------------------
// Find schedule by ID
// ------------------------------------------------------
Schedule* ScheduleManager::findScheduleById(const String &id) {
    for (auto &s : schedules)
        if (s.id == id)
            return &s;
    return nullptr;
}


// ------------------------------------------------------
// Parse HH:MM string to minutes
// ------------------------------------------------------
int ScheduleManager::parseHHMM(const String &hhmm) {
    if (hhmm.length() < 4) return -1;
    int h = hhmm.substring(0, 2).toInt();
    int m = hhmm.substring(3, 5).toInt();
    if (h < 0 || h > 23 || m < 0 || m > 59)
        return -1;
    return h * 60 + m;
}


// ------------------------------------------------------
// Check if now is inside schedule time range - FIXED
// ------------------------------------------------------
bool ScheduleManager::isNowInRange(int nowMin, int startMin, int endMin, bool disableEnd) {
    if (startMin < 0) return false;

    if (disableEnd) {
        return nowMin == startMin;
    }

    if (endMin < 0) return false;
    if (startMin == endMin) return false;

    // Simple and correct logic
    if (startMin < endMin) {
        // Same day schedule
        return (nowMin >= startMin && nowMin < endMin);
    } else {
        // Cross midnight schedule
        return (nowMin >= startMin || nowMin < endMin);
    }
}


// ------------------------------------------------------
// EXECUTE schedules - USING NTPClient
// ------------------------------------------------------
void ScheduleManager::executeDueSchedules() {
    // Update time from NTP server
    timeClient.update();
    
    int currentHour = timeClient.getHours();
    int currentMinute = timeClient.getMinutes();
    int currentDay = timeClient.getDay(); // 0=Sunday, 1=Monday, etc.
    
    // Convert to minutes since midnight
    int currentTotalMinutes = currentHour * 60 + currentMinute;
    
    // Debug: Show current time
    static int lastDisplayedMinute = -1;
    if (currentMinute != lastDisplayedMinute) {
        Serial.printf("\n🕒 Schedule check: %02d:%02d (Day %d, Total Minutes: %d)\n", 
                      currentHour, currentMinute, currentDay, currentTotalMinutes);
        lastDisplayedMinute = currentMinute;
    }
    
    // FIND ACTIVE SCHEDULES
    std::map<String, int> winner;

    for (int i = 0; i < (int)schedules.size(); i++) {
        Schedule &s = schedules[i];
        
        if (!s.active) continue;
        
        // Adjust day for NTPClient (NTPClient: 0=Sunday, our repeatDays: 0=Sunday)
        if (!s.repeatDays[currentDay]) continue;

        int startMin = parseHHMM(s.timeIn);
        int endMin = s.disableTimeOut ? -1 : parseHHMM(s.timeOut);
        
        if (currentMinute != lastDisplayedMinute) {
            Serial.printf("  📋 Checking '%s': %s(%d) - %s(%d), disable=%d\n", 
                         s.name.c_str(), s.timeIn.c_str(), startMin, 
                         s.timeOut.c_str(), endMin, s.disableTimeOut);
        }

        bool shouldTrigger = isNowInRange(currentTotalMinutes, startMin, endMin, s.disableTimeOut);
        
        if (currentMinute != lastDisplayedMinute) {
            if (s.disableTimeOut) {
                Serial.printf("    ⚡ Momentary: now=%d, start=%d, match=%d\n", 
                             currentTotalMinutes, startMin, shouldTrigger);
            } else if (startMin < endMin) {
                Serial.printf("    📅 Same-day: %d <= %d < %d = %d\n", 
                             startMin, currentTotalMinutes, endMin, shouldTrigger);
            } else {
                Serial.printf("    🌙 Cross-midnight: (%d <= %d) OR (%d < %d) = %d\n", 
                             startMin, currentTotalMinutes, currentTotalMinutes, endMin, shouldTrigger);
            }
        }
        
        if (shouldTrigger) {
            if (currentMinute != lastDisplayedMinute) {
                Serial.printf("    ✅ SCHEDULE FIRING: %s\n", s.name.c_str());
            }
            winner[s.targetId] = i;
        } else if (currentMinute != lastDisplayedMinute) {
            Serial.printf("    ❌ Not in range\n");
        }
    }

    // Only apply changes if we have winners
        // ALWAYS process turn-off logic, even when no winners
    std::map<String, bool> touched;

    // APPLY winning schedules (turn ON)
   for (auto &w : winner) {
        const String &targetId = w.first;
        
        // Check if this lamp currently has an active effect running
        if (EffectsManager::isEffectActive()) {
            EffectsManager::stopEffect();
            Serial.printf("⏹️ Schedule execution stopped active effect for lamp: %s\n", targetId.c_str());
        }
    }

    // APPLY winning schedules (turn ON)
    for (auto &w : winner) {
        const String &targetId = w.first;
        int idx = w.second;

        Schedule &s = schedules[idx];

        if (currentMinute != lastDisplayedMinute) {
            Serial.printf("  💡 Turning ON - Schedule '%s' to target: %s\n", s.name.c_str(), targetId.c_str());
        }

        Lamp lamp;
        lamp.id = s.targetId;
        lamp.name = s.name;
        lamp.color = s.color;
        lamp.brightness = s.brightness;
        lamp.isOn = true;

        LampControl::applyLampState(lamp, true);

        activeScheduleForLamp[targetId] = s.id;
        touched[targetId] = true;
    }

    // TURN OFF lamps that lost scheduling or have no active schedule
    std::vector<String> toErase;

    for (auto &kv : activeScheduleForLamp) {
        const String &lampId = kv.first;
        const String &scheduleId = kv.second;

        if (touched.find(lampId) == touched.end()) {
            // This lamp was previously controlled by a schedule but now has no active schedule
            if (currentMinute != lastDisplayedMinute) {
                Serial.printf("  🔌 Turning OFF lamp: %s (schedule ended: %s)\n", lampId.c_str(), scheduleId.c_str());
            }

            Lamp off;
            off.id = lampId;
            off.name = "Schedule Auto-Off";
            off.color = "#000000";
            off.brightness = 0;
            off.isOn = false;

            LampControl::applyLampState(off, true);

            toErase.push_back(lampId);
        }
    }

        // Clean up the tracking map
        for (auto &k : toErase) {
            activeScheduleForLamp.erase(k);
        }
            
        if (currentMinute != lastDisplayedMinute && (!winner.empty() || !toErase.empty())) {
            Serial.printf("✅ Schedule check completed - %d ON, %d OFF\n\n", winner.size(), toErase.size());
        } else if (currentMinute != lastDisplayedMinute) {
            Serial.printf("✅ Schedule check completed - no changes\n\n");
        }
}


// ------------------------------------------------------
// Initialize NTP client
// ------------------------------------------------------
void ScheduleManager::begin(AsyncWebServer &server) {
    // Start NTP client
    timeClient.begin();
    timeClient.setTimeOffset(0); // Adjust for your timezone if needed
    
    Serial.println("🕒 NTP Client started");
    
    loadFromPrefs();

    // ----------------- ADD -----------------
    server.on("/api/schedule/add", HTTP_POST,
        [](AsyncWebServerRequest*){}, NULL,
        [](AsyncWebServerRequest *req, uint8_t *data, size_t len, size_t, size_t) {

            DynamicJsonDocument doc(4096);
            if (deserializeJson(doc, (char*)data))
                return req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));

            Schedule s;
            s.id = doc["id"] | scheduleManager.generateScheduleId();
            s.name = doc["name"] | "";
            s.targetType = doc["targetType"] | "lamp";
            s.targetId = doc["targetId"] | "";

            s.timeIn  = scheduleManager.convertTo24Hour(doc["timeIn"]  | "07:00");
            s.timeOut = scheduleManager.convertTo24Hour(doc["timeOut"] | "07:01");

            s.disableTimeOut = doc["disableTimeOut"] | false;

            JsonArray rd = doc["repeatDays"].as<JsonArray>();
            for (int i = 0; i < 7; i++)
                s.repeatDays[i] = (rd && i < rd.size()) ? (bool)rd[i] : false;

            s.brightness = doc["brightness"] | 50;
            s.color = doc["color"] | "#FFD7A6";
            s.active = doc["active"] | true;

            scheduleManager.addOrUpdateSchedule(s);

            req->send(200, "application/json",
                "{\"status\":\"success\",\"id\":\"" + s.id + "\"}");
        }
    );

    // ----------------- UPDATE -----------------
    server.on("/api/schedule/update", HTTP_POST,
        [](AsyncWebServerRequest*){}, NULL,
        [](AsyncWebServerRequest *req, uint8_t *data, size_t, size_t, size_t) {

            DynamicJsonDocument doc(4096);
            if (deserializeJson(doc, (char*)data))
                return req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));

            String id = doc["id"] | "";
            if (id == "")
                return req->send(400, "application/json", JsonUtils::makeError("Missing id"));

            Schedule *old = scheduleManager.findScheduleById(id);
            if (!old)
                return req->send(404, "application/json", JsonUtils::makeError("Schedule not found"));

            Schedule s = *old;

            s.name = doc["name"] | s.name;
            s.targetType = doc["targetType"] | s.targetType;
            s.targetId = doc["targetId"] | s.targetId;

            s.timeIn  = scheduleManager.convertTo24Hour(doc["timeIn"]  | s.timeIn);
            s.timeOut = scheduleManager.convertTo24Hour(doc["timeOut"] | s.timeOut);

            s.disableTimeOut = doc["disableTimeOut"] | s.disableTimeOut;

            JsonArray rd = doc["repeatDays"].as<JsonArray>();
            for (int i = 0; i < 7; i++)
                s.repeatDays[i] = (rd && i < rd.size()) ? (bool)rd[i] : s.repeatDays[i];

            s.brightness = doc["brightness"] | s.brightness;
            s.color = doc["color"] | s.color;
            s.active = doc["active"] | s.active;

            scheduleManager.addOrUpdateSchedule(s);

            req->send(200, "application/json",
                "{\"status\":\"success\",\"id\":\"" + s.id + "\"}");
        }
    );


    // ----------------- DELETE -----------------
    server.on("/api/schedule/delete", HTTP_POST,
        [](AsyncWebServerRequest*){}, NULL,
        [](AsyncWebServerRequest *req, uint8_t *data, size_t, size_t, size_t) {

            DynamicJsonDocument doc(256);
            if (deserializeJson(doc, (char*)data))
                return req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));

            String id = doc["id"] | "";
            if (id == "")
                return req->send(400, "application/json", JsonUtils::makeError("Missing id"));

            bool ok = scheduleManager.removeSchedule(id);

            req->send(ok ? 200 : 404,
                      ok ? "{\"status\":\"success\"}" :
                           JsonUtils::makeError("Schedule not found"));
        }
    );


    // ----------------- TOGGLE -----------------
    server.on("/api/schedule/toggle", HTTP_POST,
        [](AsyncWebServerRequest*){}, NULL,
        [](AsyncWebServerRequest *req, uint8_t *data, size_t, size_t, size_t) {

            DynamicJsonDocument doc(256);
            if (deserializeJson(doc, (char*)data))
                return req->send(400, "application/json", JsonUtils::makeError("Invalid JSON"));

            String id = doc["id"] | "";
            bool active = doc["active"] | false;

            Schedule *s = scheduleManager.findScheduleById(id);
            if (!s)
                return req->send(404, "application/json", JsonUtils::makeError("Schedule not found"));

            s->active = active;
            scheduleManager.persistToPrefs();

            req->send(200, "application/json", "{\"status\":\"success\"}");
        }
    );


    // ----------------- GET ALL -----------------
    server.on("/api/schedules", HTTP_GET,
        [](AsyncWebServerRequest *req) {

            DynamicJsonDocument doc(8192);
            JsonArray arr = doc.createNestedArray("data");

            for (auto &s : scheduleManager.schedules) {
                JsonObject o = arr.createNestedObject();
                o["id"] = s.id;
                o["name"] = s.name;
                o["targetType"] = s.targetType;
                o["targetId"] = s.targetId;
                o["timeIn"] = s.timeIn;
                o["timeOut"] = s.timeOut;
                o["disableTimeOut"] = s.disableTimeOut;

                JsonArray rd = o.createNestedArray("repeatDays");
                for (int i = 0; i < 7; i++)
                    rd.add(s.repeatDays[i]);

                o["brightness"] = s.brightness;
                o["color"] = s.color;
                o["active"] = s.active;
            }

            String out;
            serializeJson(doc, out);
            req->send(200, "application/json", out);
        }
    );
}
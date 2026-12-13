#pragma once
using SemaphoreHandle_t=void*;
constexpr int portMAX_DELAY=0;
inline SemaphoreHandle_t xSemaphoreCreateMutex() { static int lock; return &lock; }
inline void xSemaphoreTake(SemaphoreHandle_t,int) {}
inline void xSemaphoreGive(SemaphoreHandle_t) {}

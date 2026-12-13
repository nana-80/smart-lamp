#pragma once
#include <cstring>
inline void mbedtls_platform_zeroize(void* data, size_t size) { std::memset(data,0,size); }

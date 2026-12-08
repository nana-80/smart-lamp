#include "mdns_advertiser.h"
#include <ESPmDNS.h>
#include <WiFi.h>
#include <stdio.h>
#include <string.h>
namespace euphoria {
bool MdnsAdvertiser::start(const char* id,ProductType product,uint16_t port,bool secureServerReady) {
  if(active_ || !secureServerReady || !port || !id || strnlen(id,13)!=12 || WiFi.status()!=WL_CONNECTED) return false;
  for(size_t i=0;i<12;i++) { char c=id[i]; if(!((c>='0'&&c<='9')||(c>='A'&&c<='F'))) return false; }
  if(product!=ProductType::Lamp && product!=ProductType::Strip) return false;
  char host[22]; snprintf(host,sizeof(host),"euphoria-%s",id);
  if(!MDNS.begin(host)) return false;
  if(!MDNS.addService("euphoria","tcp",port)) { MDNS.end(); return false; }
  char service[]="euphoria", proto[]="tcp", idKey[]="id", typeKey[]="product", versionKey[]="protocol", transportKey[]="transport";
  char idValue[13]; memcpy(idValue,id,13); char lamp[]="lamp",strip[]="strip",version[]="1",transport[]="https";
  if(!MDNS.addServiceTxt(service,proto,idKey,idValue) || !MDNS.addServiceTxt(service,proto,typeKey,product==ProductType::Lamp?lamp:strip) ||
     !MDNS.addServiceTxt(service,proto,versionKey,version) || !MDNS.addServiceTxt(service,proto,transportKey,transport)) { MDNS.end(); return false; }
  active_=true; return true;
}
void MdnsAdvertiser::stop() { if(active_) { MDNS.end(); active_=false; } }
}

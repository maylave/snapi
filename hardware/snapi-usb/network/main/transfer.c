#include "esp_http_server.h"
#include "esp_timer.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// The HTTP server runs these handlers serially. Only one chunk is held at once.
#define CHUNK 32768
static struct {
    char id[33], name[240];
    unsigned total, offset, length;
    unsigned char *data;
    int64_t last_activity;
} transfer;

static esp_err_t reject(httpd_req_t *r) {
    httpd_resp_set_status(r, "409 Conflict");
    return httpd_resp_sendstr(r, "Transfer state changed");
}
static esp_err_t state(httpd_req_t *r) {
    char json[512];
    snprintf(json,sizeof(json),"{\"id\":\"%s\",\"name\":\"%s\",\"total\":%u,\"offset\":%u,\"ready\":%u}",
             transfer.id,transfer.name,transfer.total,transfer.offset,transfer.length);
    char progress[80];
    snprintf(progress,sizeof(progress),"%s,%u,%u",transfer.id,transfer.offset,transfer.length);
    httpd_resp_set_hdr(r,"X-Progress",progress);
    httpd_resp_set_hdr(r,"Cache-Control","no-store");
    return httpd_resp_sendstr(r,json);
}
static esp_err_t begin(httpd_req_t *r) {
    char id[33], name[240], size[12];
    if (httpd_req_get_hdr_value_str(r,"X-Transfer",id,sizeof(id)) ||
        strlen(id)!=32 || strspn(id,"0123456789abcdef")!=32 ||
        httpd_req_get_hdr_value_str(r,"X-Name",name,sizeof(name)) ||
        strspn(name,"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%-_.!~*'()")!=strlen(name) ||
        httpd_req_get_hdr_value_str(r,"X-Size",size,sizeof(size))) return reject(r);
    char *end;
    unsigned long long total=strtoull(size,&end,10);
    if (*end || !total || total>0xffffffffULL) return reject(r);
    if (strcmp(id,transfer.id)!=0) {
        if (transfer.total!=transfer.offset && esp_timer_get_time()-transfer.last_activity<300000000LL) return reject(r);
        free(transfer.data);
        memset(&transfer,0,sizeof(transfer));
        strcpy(transfer.id,id);
        strcpy(transfer.name,name);
        transfer.total=(unsigned)total;
    }
    transfer.last_activity=esp_timer_get_time();
    return state(r);
}
static bool matches(httpd_req_t *r) {
    char id[33], offset[16], expected[16];
    snprintf(expected,sizeof(expected),"%u",transfer.offset);
    return transfer.id[0] && !httpd_req_get_hdr_value_str(r,"X-Transfer",id,sizeof(id)) &&
           !strcmp(id,transfer.id) && !httpd_req_get_hdr_value_str(r,"X-Offset",offset,sizeof(offset)) &&
           !strcmp(offset,expected);
}
static esp_err_t chunk(httpd_req_t *r) {
    if (!matches(r)) return reject(r);
    if (r->method==HTTP_GET) {
        if (!transfer.length) return reject(r);
        httpd_resp_set_type(r,"application/octet-stream");
        httpd_resp_set_hdr(r,"Cache-Control","no-store");
        return httpd_resp_send(r,(const char*)transfer.data,transfer.length);
    }
    if (r->method==HTTP_DELETE) {
        if (!transfer.length) return reject(r);
        transfer.offset+=transfer.length;
        transfer.length=0;
        free(transfer.data);
        transfer.data=NULL;
    } else {
        if (transfer.length || !r->content_len || r->content_len>CHUNK ||
            r->content_len>transfer.total-transfer.offset) return reject(r);
        unsigned char *data=malloc(r->content_len);
        if (!data) return reject(r);
        size_t used=0;
        while (used<r->content_len) {
            int n=httpd_req_recv(r,(char*)data+used,r->content_len-used);
            if (n<=0) {free(data);return ESP_FAIL;}
            used+=n;
        }
        transfer.data=data;
        transfer.length=used;
    }
    transfer.last_activity=esp_timer_get_time();
    return state(r);
}
esp_err_t register_transfer(httpd_handle_t server) {
    const httpd_uri_t routes[]={
        {.uri="/transfer",.method=HTTP_GET,.handler=state},
        {.uri="/transfer",.method=HTTP_POST,.handler=begin},
        {.uri="/chunk",.method=HTTP_POST,.handler=chunk},
        {.uri="/chunk",.method=HTTP_GET,.handler=chunk},
        {.uri="/chunk",.method=HTTP_DELETE,.handler=chunk}
    };
    for(size_t i=0;i<sizeof(routes)/sizeof(routes[0]);i++){
        esp_err_t err=httpd_register_uri_handler(server,&routes[i]);
        if(err!=ESP_OK)return err;
    }
    return ESP_OK;
}

#include "mailbox.h"
#include <dirent.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "cJSON.h"
#include "esp_random.h"

extern const char page[] asm("_binary_index_html_start");
#define MAX_PAYLOAD (256 * 1024)

static esp_err_t identify(httpd_req_t *request)
{
    httpd_resp_set_hdr(request, "X-Snapi-USB", "1");
    return httpd_resp_sendstr(request, "Snapi USB");
}

static esp_err_t serve_page(httpd_req_t *request)
{
    httpd_resp_set_type(request, "text/html; charset=utf-8");
    return httpd_resp_sendstr(request, page);
}

static esp_err_t list_items(httpd_req_t *request)
{
    DIR *dir = opendir("/mail");
    cJSON *items = cJSON_CreateArray();
    if (!dir || !items) {
        if (dir) closedir(dir);
        cJSON_Delete(items);
        return httpd_resp_send_err(request, HTTPD_500_INTERNAL_SERVER_ERROR, "Storage unavailable");
    }
    struct dirent *entry;
    while ((entry = readdir(dir))) {
        if (strlen(entry->d_name) != 8 || strspn(entry->d_name, "0123456789abcdef") != 8) continue;
        char path[20], name[240];
        snprintf(path, sizeof(path), "/mail/%.8s", entry->d_name);
        FILE *file = fopen(path, "rb");
        if (!file) continue;
        int kind = fgetc(file);
        bool valid = fgets(name, sizeof(name), file) && strchr(name, '\n');
        fclose(file);
        if (!valid) continue;
        *strchr(name, '\n') = 0;
        cJSON *item = cJSON_CreateObject();
        if (!item) break;
        cJSON_AddItemToArray(items, item);
        cJSON_AddStringToObject(item, "id", entry->d_name);
        cJSON_AddStringToObject(item, "name", name);
        cJSON_AddBoolToObject(item, "note", kind == 'n');
    }
    closedir(dir);
    char *json = cJSON_PrintUnformatted(items);
    cJSON_Delete(items);
    if (!json) return httpd_resp_send_err(request, HTTPD_500_INTERNAL_SERVER_ERROR, "Out of memory");
    httpd_resp_set_type(request, "application/json");
    esp_err_t result = httpd_resp_sendstr(request, json);
    free(json);
    return result;
}

static esp_err_t upload(httpd_req_t *request)
{
    char name[240], kind[8], marker[4], path[20], buffer[1024];
    if (httpd_req_get_hdr_value_str(request, "X-Snapi-USB", marker, sizeof(marker)) != ESP_OK ||
        strcmp(marker, "1") ||
        httpd_req_get_hdr_value_str(request, "X-Name", name, sizeof(name)) != ESP_OK ||
        !name[0] || strspn(name, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%-_.!~*'()") != strlen(name) ||
        httpd_req_get_hdr_value_str(request, "X-Kind", kind, sizeof(kind)) != ESP_OK ||
        (strcmp(kind, "note") && strcmp(kind, "file")) ||
        !request->content_len || request->content_len > MAX_PAYLOAD) {
        return httpd_resp_send_err(request, HTTPD_400_BAD_REQUEST, "Invalid item");
    }
    do {
        snprintf(path, sizeof(path), "/mail/%08lx", (unsigned long)esp_random());
    } while (access(path, F_OK) == 0);
    FILE *file = fopen("/mail/pending", "wb");
    if (!file) return httpd_resp_send_err(request, HTTPD_500_INTERNAL_SERVER_ERROR, "Storage unavailable");
    bool ok = fprintf(file, "%c%s\n", kind[0], name) > 0;
    size_t remaining = request->content_len;
    while (ok && remaining) {
        int got = httpd_req_recv(request, buffer, remaining < sizeof(buffer) ? remaining : sizeof(buffer));
        if (got <= 0) { ok = false; break; }
        ok = fwrite(buffer, 1, got, file) == (size_t)got;
        remaining -= got;
    }
    ok = fclose(file) == 0 && ok;
    if (!ok || rename("/mail/pending", path) != 0) {
        unlink("/mail/pending");
        return httpd_resp_send_err(request, HTTPD_500_INTERNAL_SERVER_ERROR, "Upload interrupted or storage full");
    }
    httpd_resp_set_status(request, "201 Created");
    return httpd_resp_sendstr(request, "{}");
}

static esp_err_t download(httpd_req_t *request)
{
    const char *id = request->uri + strlen("/items/");
    if (strlen(id) != 8 || strspn(id, "0123456789abcdef") != 8)
        return httpd_resp_send_err(request, HTTPD_404_NOT_FOUND, "Unknown item");
    char path[20], buffer[1024], name[240], disposition[280];
    snprintf(path, sizeof(path), "/mail/%.8s", id);
    FILE *file = fopen(path, "rb");
    if (!file) return httpd_resp_send_err(request, HTTPD_404_NOT_FOUND, "Unknown item");
    int kind = fgetc(file);
    if (!fgets(name, sizeof(name), file) || !strchr(name, '\n')) {
        fclose(file);
        return httpd_resp_send_err(request, HTTPD_500_INTERNAL_SERVER_ERROR, "Invalid item");
    }
    *strchr(name, '\n') = 0;
    httpd_resp_set_type(request, kind == 'n' ? "text/plain; charset=utf-8" : "application/octet-stream");
    if (kind != 'n') {
        snprintf(disposition, sizeof(disposition), "attachment; filename*=UTF-8''%s", name);
        httpd_resp_set_hdr(request, "Content-Disposition", disposition);
    }
    size_t size;
    esp_err_t result = ESP_OK;
    while ((size = fread(buffer, 1, sizeof(buffer), file)) != 0) {
        result = httpd_resp_send_chunk(request, buffer, size);
        if (result != ESP_OK) break;
    }
    if (ferror(file)) result = ESP_FAIL;
    fclose(file);
    return result == ESP_OK ? httpd_resp_send_chunk(request, NULL, 0) : result;
}

esp_err_t snapi_mailbox_register(httpd_handle_t server)
{
    const httpd_uri_t routes[] = {
        { .uri = "/", .method = HTTP_GET, .handler = serve_page },
        { .uri = "/identity", .method = HTTP_GET, .handler = identify },
        { .uri = "/items", .method = HTTP_GET, .handler = list_items },
        { .uri = "/items", .method = HTTP_POST, .handler = upload },
        { .uri = "/items/*", .method = HTTP_GET, .handler = download },
    };
    for (size_t i = 0; i < sizeof(routes) / sizeof(*routes); i++) {
        esp_err_t result = httpd_register_uri_handler(server, &routes[i]);
        if (result != ESP_OK) return result;
    }
    return ESP_OK;
}

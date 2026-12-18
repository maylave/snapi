#include <stdlib.h>
#include "esp_wifi.h"
#include "nvs_flash.h"
#include "esp_spiffs.h"
#include "mailbox.h"
#include <string.h>
#include "esp_event.h"
#include "esp_http_server.h"
#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_netif_defaults.h"
#include "tinyusb.h"
#include "tinyusb_net.h"

esp_err_t register_transfer(httpd_handle_t server);
static esp_netif_t *usb_netif;

static esp_err_t transmit(void *handle, void *frame, size_t length)
{
    return tinyusb_net_send_sync(frame, length, NULL, pdMS_TO_TICKS(100));
}

static void release_frame(void *handle, void *frame)
{
    free(frame);
}

static esp_err_t receive(void *frame, uint16_t length, void *context)
{
    if (!usb_netif) {
        return ESP_ERR_INVALID_STATE;
    }
    void *copy = malloc(length);
    if (!copy) {
        return ESP_ERR_NO_MEM;
    }
    memcpy(copy, frame, length);
    return esp_netif_receive(usb_netif, copy, length, copy);
}

static void start_wifi(void)
{
    ESP_ERROR_CHECK(nvs_flash_init());
    esp_netif_t *wifi_ap = esp_netif_create_default_wifi_ap();
    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    if (strlen(CONFIG_SNAPI_WIFI_PASSWORD) < 8) {
        return;
    }
    ESP_ERROR_CHECK(esp_wifi_init(&init));
    ESP_ERROR_CHECK(esp_wifi_set_storage(WIFI_STORAGE_RAM));
    wifi_config_t settings = {.ap = {
        .ssid = "Snapi USB",
        .password = CONFIG_SNAPI_WIFI_PASSWORD,
        .max_connection = 3,
        .authmode = WIFI_AUTH_WPA2_PSK,
    }};
    ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_AP));
    ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_AP, &settings));
    ESP_ERROR_CHECK(esp_wifi_start());
    ESP_ERROR_CHECK(esp_netif_napt_enable(wifi_ap));
}

void app_main(void)
{
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());

    const tinyusb_config_t usb = {0};
    ESP_ERROR_CHECK(tinyusb_driver_install(&usb));

    static tinyusb_net_config_t link = {.on_recv_callback = receive};
    ESP_ERROR_CHECK(esp_read_mac(link.mac_addr, ESP_MAC_WIFI_STA));
    ESP_ERROR_CHECK(tinyusb_net_init(TINYUSB_USBDEV_0, &link));

    esp_netif_ip_info_t address = {
        .ip = { .addr = ESP_IP4TOADDR(192, 168, 77, 1) },
        .netmask = { .addr = ESP_IP4TOADDR(255, 255, 255, 0) },
    };
    esp_netif_inherent_config_t base = {
        .flags = ESP_NETIF_DHCP_SERVER | ESP_NETIF_FLAG_AUTOUP,
        .if_key = "SNAPI_USB",
        .if_desc = "Snapi USB",
        .ip_info = &address,
    };
    esp_netif_driver_ifconfig_t driver = {
        .handle = &link,
        .transmit = transmit,
        .driver_free_rx_buffer = release_frame,
    };
    esp_netif_config_t config = {
        .base = &base,
        .driver = &driver,
        .stack = ESP_NETIF_NETSTACK_DEFAULT_ETH,
    };
    usb_netif = esp_netif_new(&config);
    ESP_ERROR_CHECK(usb_netif ? ESP_OK : ESP_FAIL);
    uint8_t device_mac[6];
    memcpy(device_mac, link.mac_addr, sizeof(device_mac));
    device_mac[0] ^= 0x02;
    ESP_ERROR_CHECK(esp_netif_set_mac(usb_netif, device_mac));
    esp_netif_action_start(usb_netif, NULL, 0, NULL);
    esp_netif_action_connected(usb_netif, NULL, 0, NULL);

    start_wifi();
    const esp_vfs_spiffs_conf_t storage = {
        .base_path = "/mail",
        .partition_label = "mailbox",
        .max_files = 4,
        .format_if_mount_failed = false,
    };
    ESP_ERROR_CHECK(esp_vfs_spiffs_register(&storage));
    httpd_config_t http_config = HTTPD_DEFAULT_CONFIG();
    http_config.max_uri_handlers = 12;
    http_config.uri_match_fn = httpd_uri_match_wildcard;
    httpd_handle_t server;
    ESP_ERROR_CHECK(httpd_start(&server, &http_config));
    ESP_ERROR_CHECK(register_transfer(server));
    ESP_ERROR_CHECK(snapi_mailbox_register(server));
}

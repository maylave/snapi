idf_component_register(SRCS "network.c" "mailbox.c" "transfer.c"
                       PRIV_REQUIRES esp_timer esp_netif esp_http_server esp_event esp_wifi nvs_flash spiffs json
                       EMBED_TXTFILES "index.html")
spiffs_create_partition_image(mailbox "${CMAKE_CURRENT_LIST_DIR}/mailbox-image" FLASH_IN_PROJECT)

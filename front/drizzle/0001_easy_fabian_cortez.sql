CREATE TABLE `message_labels` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`message_id` integer NOT NULL,
	`label_type` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `devices` ADD `sync_mode` text DEFAULT 'restricted' NOT NULL;--> statement-breakpoint
ALTER TABLE `devices` ADD `max_file_size` integer DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE `devices` ADD `sync_all_chats` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `devices` ADD `allowed_chats` text DEFAULT '' NOT NULL;
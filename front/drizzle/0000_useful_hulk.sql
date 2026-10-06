CREATE TABLE `chat_folders` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`parent_id` text,
	`icon` text,
	`color` text,
	`expanded` integer DEFAULT true,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `chats` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`avatar_url` text
);
--> statement-breakpoint
CREATE TABLE `devices` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`ip_address` text NOT NULL,
	`http_port` integer DEFAULT 45454 NOT NULL,
	`type` text DEFAULT 'other' NOT NULL,
	`user_id` text NOT NULL,
	`send_status` text DEFAULT 'pending' NOT NULL,
	`receive_status` text DEFAULT 'pending' NOT NULL,
	`last_seen_at` integer,
	`last_sync_at` integer,
	`created_at` integer DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` integer DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `folder_chats` (
	`folder_id` text NOT NULL,
	`chat_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`folder_id`, `chat_id`),
	FOREIGN KEY (`folder_id`) REFERENCES `chat_folders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`chat_id`) REFERENCES `chats`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `message_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`message_id` integer NOT NULL,
	`position` integer NOT NULL,
	`type` text NOT NULL,
	`file_name` text,
	`file_url` text,
	`file_size` text,
	`meta` text,
	FOREIGN KEY (`message_id`) REFERENCES `messages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`uid` text NOT NULL,
	`chat_id` text NOT NULL,
	`sender_id` text NOT NULL,
	`origin_device_id` text,
	`text_content` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`chat_id`) REFERENCES `chats`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `messages_uid_unique` ON `messages` (`uid`);